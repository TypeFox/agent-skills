// The per-file pass. Several tests pin the matcher's deliberate skips
// (placeholders, build directories, unanchored segments): those document
// design intent, not accidents.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { suite, test } from 'node:test';
import {
    firstSegmentAnchored, loadJustRecipes, loadMakeTargets, loadScripts, looksLikePath,
    pathExists, resolveAdr, splitCrossRepo
} from '../src/checker.ts';
import { parseFrontmatter } from '../src/frontmatter.ts';
import { cited, errors, mkdir, runChecker, tmp, warnings, write } from './helpers.ts';

suite('TestParseFrontmatter', () => {
    test('test_no_frontmatter', () => {
        assert.deepEqual(parseFrontmatter(['# Title', 'text']), [null, 0]);
    });

    test('test_empty_input', () => {
        assert.deepEqual(parseFrontmatter([]), [null, 0]);
    });

    test('test_unterminated_block_treated_as_absent', () => {
        assert.deepEqual(parseFrontmatter(['---', 'key: value']), [null, 0]);
    });

    test('test_scalar_value_and_line_numbers', () => {
        const [data, end] = parseFrontmatter(['---', 'status: accepted', '---']);
        assert.deepEqual(data, new Map([['status', { values: ['accepted'], line: 2 }]]));
        assert.equal(end, 3);
    });

    test('test_empty_scalar_gives_empty_list', () => {
        const [data] = parseFrontmatter(['---', 'status:', '---']);
        assert.deepEqual(data!.get('status')!.values, []);
    });

    test('test_inline_list', () => {
        const [data] = parseFrontmatter(['---', 'depends-on: [plan-a, \'plan-b\']', '---']);
        assert.deepEqual(data!.get('depends-on')!.values, ['plan-a', 'plan-b']);
    });

    test('test_dash_list_appends_to_preceding_key', () => {
        const [data] = parseFrontmatter(['---', 'depends-on:', '  - plan-a', '  - plan-b', '---']);
        assert.deepEqual(data!.get('depends-on')!.values, ['plan-a', 'plan-b']);
    });

    test('test_comments_and_blank_lines_ignored', () => {
        const [data] = parseFrontmatter(['---', '# a comment', '', 'status: accepted  # trailing', '---']);
        assert.deepEqual(data!.get('status')!.values, ['accepted']);
    });

    test('test_quoted_scalars_stripped', () => {
        const [data] = parseFrontmatter(['---', 'title: "Hello"', '---']);
        assert.deepEqual(data!.get('title')!.values, ['Hello']);
    });
});

suite('TestLooksLikePath', () => {
    for (const token of [
        'docs/guide.md',
        'scripts/check_docs.py',
        './run.sh',
        'src/utils/', // a trailing slash asserts a directory
        'config/Makefile' // a known filename after a slash
    ]) {
        test(`test_accepted[${token}]`, () => {
            assert.ok(looksLikePath(token));
        });
    }

    for (const token of [
        'Makefile', // a bare filename: generic prose, not a location
        'CLAUDE.md',
        'https://example.com/a.md',
        '/absolute/path.md',
        'docs/<name>.md', // placeholder
        'docs/$VAR/x.md',
        'a b/c.md', // space
        '../up.md', // parent traversal
        '-v',
        '#anchor',
        'src/image.png', // extension not in the allowlist
        ''
    ]) {
        test(`test_rejected[${token}]`, () => {
            assert.ok(!looksLikePath(token));
        });
    }
});

suite('TestPathResolution', () => {
    test('test_resolves_relative_to_root_or_doc_dir', () => {
        const root = tmp();
        write(root, 'docs/guide.md');
        assert.ok(pathExists('docs/guide.md', root, path.join(root, 'sub')));
        assert.ok(pathExists('guide.md', root, path.join(root, 'docs')));
        assert.ok(!pathExists('gone.md', root, path.join(root, 'docs')));
    });

    test('test_anchor_and_trailing_slash_stripped', () => {
        const root = tmp();
        write(root, 'docs/guide.md');
        assert.ok(pathExists('docs/guide.md#section', root, root));
        assert.ok(pathExists('docs/', root, root));
    });

    test('test_first_segment_must_be_real_directory', () => {
        const root = tmp();
        mkdir(root, 'docs');
        assert.ok(firstSegmentAnchored('docs/x.md', root, root));
        assert.ok(!firstSegmentAnchored('application/json', root, root));
    });

    test('test_build_dirs_never_anchor', () => {
        const root = tmp();
        mkdir(root, 'dist');
        assert.ok(!firstSegmentAnchored('dist/app.js', root, root));
    });

    test('test_explicit_dot_slash_always_anchors', () => {
        const root = tmp();
        assert.ok(firstSegmentAnchored('./anything', root, root));
    });

    test('test_dot_folder_keeps_its_dot', () => {
        // `.github` is the segment, not `github`: only a leading `./` is
        // stripped, never the dot that begins a name.
        const root = tmp();
        mkdir(root, '.github');
        mkdir(root, 'next');
        assert.ok(firstSegmentAnchored('.github/workflows/ci.yml', root, root));
        assert.ok(firstSegmentAnchored('./.github/workflows/ci.yml', root, root));
        assert.ok(!firstSegmentAnchored('.next/static/app.js', root, root)); // a build dir, though `next/` exists
    });
});

suite('TestResolveAdr', () => {
    function adrDir(): string {
        const root = tmp();
        write(root, 'docs/adr/0002-use-postgres.md');
        write(root, 'docs/adr/0010-drop-cache.md');
        return path.join(root, 'docs', 'adr');
    }

    for (const token of [
        '0002-use-postgres.md', // full filename
        '0002-use-postgres', // stem
        'ADR-2', // canonical reference
        'adr2', // sloppy variants still resolve
        '2',
        '0002'
    ]) {
        test(`test_resolves[${token}]`, () => {
            const resolved = resolveAdr(adrDir(), token);
            assert.ok(resolved !== null);
            assert.equal(path.basename(resolved, '.md'), '0002-use-postgres');
        });
    }

    for (const token of ['ADR-3', 'nonexistent', 'ADR-10x']) {
        test(`test_unresolvable[${token}]`, () => {
            assert.equal(resolveAdr(adrDir(), token), null);
        });
    }
});

suite('TestLoaders', () => {
    test('test_scripts_union_across_candidates', () => {
        const root = tmp();
        write(root, 'package.json', '{"scripts": {"build": "x"}}');
        write(root, 'sub/package.json', '{"scripts": {"test": "y"}}');
        const scripts = loadScripts([root, path.join(root, 'sub')]);
        assert.deepEqual(Object.keys(scripts!).sort(), ['build', 'test']);
    });

    test('test_scripts_none_without_manifest_but_empty_on_bad_json', () => {
        const root = tmp();
        assert.equal(loadScripts([root]), null);
        write(root, 'package.json', 'not json{');
        assert.equal(loadScripts([root]), null);
    });

    test('test_make_targets', () => {
        const root = tmp();
        write(root, 'Makefile', `\
            .PHONY: build test
            build: deps
            \tgo build
            test lint:
            \tgo test
            %.o: %.c
            VAR := value
            `);
        assert.deepEqual(loadMakeTargets([root]), new Set(['build', 'test', 'lint']));
    });

    test('test_make_none_without_makefile', () => {
        assert.equal(loadMakeTargets([tmp()]), null);
    });

    test('test_just_recipes', () => {
        const root = tmp();
        write(root, 'justfile', `\
            set export := true
            version := "1.0"
            default:
            \techo hi
            @quiet-recipe:
            \techo shh
            build target="all": default
            \techo {{target}}
            `);
        // Recipes with default-valued parameters count; := settings do not.
        assert.deepEqual(loadJustRecipes([root]), new Set(['default', 'quiet-recipe', 'build']));
    });

    test('test_just_none_without_justfile', () => {
        assert.equal(loadJustRecipes([tmp()]), null);
    });
});

suite('TestInlinePathChecks', () => {
    test('test_missing_path_is_error', () => {
        const root = tmp();
        mkdir(root, 'scripts');
        const doc = write(root, 'AGENTS.md', 'Run `scripts/gone.py` first.');
        assert.deepEqual(cited(errors(runChecker(root, doc))), ['scripts/gone.py']);
    });

    test('test_dot_folder_paths_are_judged', () => {
        // A path under `.github/` was once read as `github/` and never judged,
        // so a dead workflow reference passed.
        const root = tmp();
        write(root, '.github/workflows/ci.yml');
        const doc = write(root, 'AGENTS.md', 'CI is `.github/workflows/ci.yml`, not `.github/workflows/gone.yml`.');
        const checker = runChecker(root, doc);
        assert.deepEqual(cited(errors(checker)), ['.github/workflows/gone.yml']);
        assert.equal(checker.checked, 2);
        assert.equal(checker.skipped.length, 0);
    });

    test('test_unanchored_dot_folder_skip_names_the_dot', () => {
        const root = tmp();
        const doc = write(root, 'AGENTS.md', 'The container is `.devcontainer/devcontainer.json`.');
        const checker = runChecker(root, doc);
        assert.equal(checker.findings.length, 0);
        assert.deepEqual(checker.skipped.map(s => s.token), ['.devcontainer/devcontainer.json']);
        assert.ok(checker.skipped[0]!.reason.includes('".devcontainer"'));
    });

    test('test_dot_build_dir_paths_skipped_as_build_output', () => {
        const root = tmp();
        mkdir(root, '.next');
        const doc = write(root, 'AGENTS.md', 'The bundle lands in `.next/static/app.js`.');
        const checker = runChecker(root, doc);
        assert.equal(checker.findings.length, 0);
        assert.equal(checker.checked, 0);
        assert.ok(checker.skipped[0]!.reason.includes('build/output'));
    });

    test('test_existing_path_is_clean', () => {
        const root = tmp();
        write(root, 'scripts/run.py');
        const doc = write(root, 'AGENTS.md', 'Run `scripts/run.py` first.');
        const checker = runChecker(root, doc);
        assert.equal(checker.findings.length, 0);
        assert.equal(checker.checked, 1);
    });

    test('test_md_reference_checked_even_without_anchored_segment', () => {
        // A .md cross-link is unambiguous even when its first segment does
        // not exist: that is the broken-link case.
        const root = tmp();
        const doc = write(root, 'AGENTS.md', 'See `guides/setup.md`.');
        assert.deepEqual(cited(errors(runChecker(root, doc))), ['guides/setup.md']);
    });

    test('test_unanchored_non_md_token_skipped', () => {
        // `application/json` has no path-like extension, so it never looks
        // like a path: silent, and no skip note either.
        const root = tmp();
        const doc = write(root, 'AGENTS.md', 'Send `application/json` bodies.');
        const checker = runChecker(root, doc);
        assert.equal(checker.findings.length, 0);
        assert.equal(checker.checked, 0);
        assert.equal(checker.skipped.length, 0);
    });

    test('test_unanchored_pathlike_token_recorded_as_skip', () => {
        // A real-looking nested path whose first segment does not anchor was
        // once dropped without a signal. The skip is recorded for --verbose.
        const root = tmp();
        const doc = write(root, 'AGENTS.md', 'Bundled via `extension/esbuild.mjs`.');
        const checker = runChecker(root, doc);
        assert.equal(checker.findings.length, 0);
        assert.equal(checker.checked, 0);
        assert.deepEqual(checker.skipped.map(s => s.token), ['extension/esbuild.mjs']);
        assert.ok(checker.skipped[0]!.reason.includes('extension')); // names the segment
    });

    test('test_build_dir_paths_skipped_but_recorded', () => {
        const root = tmp();
        mkdir(root, 'dist');
        const doc = write(root, 'AGENTS.md', 'Ship `dist/bundle.js` only.');
        const checker = runChecker(root, doc);
        assert.equal(checker.findings.length, 0);
        assert.deepEqual(checker.skipped.map(s => s.token), ['dist/bundle.js']);
    });

    test('test_bare_filename_not_checked', () => {
        const root = tmp();
        const doc = write(root, 'AGENTS.md', 'Add a `Makefile` if you like.');
        const checker = runChecker(root, doc);
        assert.equal(checker.findings.length, 0);
        assert.equal(checker.checked, 0);
    });

    test('test_extensionless_dot_slash_prose_recorded_as_skip', () => {
        // The observed false positive: an illustrative import specifier whose
        // anchor folder is named in prose. A skip, not an error.
        const root = tmp();
        const doc = write(root, 'AGENTS.md', 'Same folder: relative, e.g. `./BlogArticleCard`.');
        const checker = runChecker(root, doc);
        assert.equal(checker.findings.length, 0);
        assert.equal(checker.checked, 0);
        assert.deepEqual(checker.skipped.map(s => s.token), ['./BlogArticleCard']);
    });

    test('test_extensionless_dot_slash_prose_resolving_is_clean', () => {
        const root = tmp();
        write(root, 'tools/helper.py');
        const doc = write(root, 'AGENTS.md', 'Helpers live in `./tools`.');
        const checker = runChecker(root, doc);
        assert.equal(checker.findings.length, 0);
        assert.equal(checker.checked, 1);
    });

    test('test_dot_slash_with_extension_still_error_in_prose', () => {
        const root = tmp();
        const doc = write(root, 'AGENTS.md', 'Run `./missing.sh` once.');
        assert.deepEqual(cited(errors(runChecker(root, doc))), ['./missing.sh']);
    });

    test('test_doc_relative_paths_resolve', () => {
        const root = tmp();
        write(root, 'docs/setup/install.md');
        const doc = write(root, 'docs/guide.md', 'See `setup/install.md`.');
        assert.equal(errors(runChecker(root, doc)).length, 0);
    });
});

suite('TestSplitCrossRepo', () => {
    const recognized: Array<[string, [string, string]]> = [
        ['sprotty:docs/design.md', ['sprotty', 'docs/design.md']],
        ['sprotty:docs/', ['sprotty', 'docs/']],
        ['sprotty:README.md', ['sprotty', 'README.md']],
        ['my-repo:config/Makefile', ['my-repo', 'config/Makefile']],
        ['sprotty:docs/design.md#routing', ['sprotty', 'docs/design.md#routing']]
    ];
    for (const [token, expected] of recognized) {
        test(`test_recognized[${token}]`, () => {
            assert.deepEqual(splitCrossRepo(token), expected);
        });
    }

    for (const token of [
        'docs/design.md', // no colon: a plain local path
        'https://example.com/a.md',
        'mailto:a@b.md',
        '12:30', // the tail is no file reference
        'key:value',
        'C:/absolute.md', // the path part must not be absolute
        'repo:../up.md', // no parent traversal
        'repo:./x.md',
        'repo:src/image.png' // an unknown extension stays out
    ]) {
        test(`test_rejected[${token}]`, () => {
            assert.equal(splitCrossRepo(token), null);
        });
    }
});

suite('TestCrossRepoRefs', () => {
    test('test_live_sibling_path_is_clean', () => {
        const base = tmp();
        write(base, 'sibling/docs/design.md');
        const root = path.join(base, 'repo');
        const doc = write(root, 'AGENTS.md', 'See `sibling:docs/design.md`.');
        const checker = runChecker(root, doc);
        assert.equal(checker.findings.length, 0);
        assert.equal(checker.checked, 1);
    });

    test('test_dead_sibling_path_is_error', () => {
        // With the sibling checked out, a dead cross-repo path fails instead
        // of being indistinguishable from prose.
        const base = tmp();
        write(base, 'sibling/docs/other.md');
        const root = path.join(base, 'repo');
        const doc = write(root, 'AGENTS.md', 'See `sibling:docs/gone.md`.');
        assert.deepEqual(cited(errors(runChecker(root, doc))), ['sibling:docs/gone.md']);
    });

    test('test_missing_sibling_checkout_is_skipped', () => {
        const base = tmp();
        const root = path.join(base, 'repo');
        const doc = write(root, 'AGENTS.md', 'See `sprotty:docs/design.md`.');
        const checker = runChecker(root, doc);
        assert.equal(checker.findings.length, 0);
        assert.equal(checker.checked, 0);
        assert.equal(checker.skipped.length, 1); // visible under --verbose
    });

    test('test_bare_filename_with_repo_prefix_checked', () => {
        // Unlike a bare `CHANGELOG.md` in prose, the prefix makes this an
        // explicit location claim, so it is judged.
        const base = tmp();
        mkdir(base, 'sibling');
        const root = path.join(base, 'repo');
        const doc = write(root, 'AGENTS.md', 'See `sibling:CHANGELOG.md`.');
        assert.deepEqual(cited(errors(runChecker(root, doc))), ['sibling:CHANGELOG.md']);
    });

    test('test_cross_repo_markdown_link_checked', () => {
        const base = tmp();
        write(base, 'sibling/docs/design.md');
        const root = path.join(base, 'repo');
        const doc = write(root, 'AGENTS.md', '[design](sibling:docs/gone.md)');
        assert.deepEqual(cited(errors(runChecker(root, doc))), ['sibling:docs/gone.md']);
    });

    test('test_uri_scheme_link_target_not_judged', () => {
        const root = tmp();
        const doc = write(root, 'AGENTS.md', '[ext](vscode:extension/foo.bar)');
        const checker = runChecker(root, doc);
        assert.equal(checker.findings.length, 0);
        assert.equal(checker.checked, 0);
    });
});

suite('TestMarkdownLinks', () => {
    test('test_dead_link_is_error', () => {
        const root = tmp();
        const doc = write(root, 'AGENTS.md', '[setup](docs/setup.md)');
        assert.deepEqual(cited(errors(runChecker(root, doc))), ['docs/setup.md']);
    });

    test('test_live_link_with_anchor_is_clean', () => {
        const root = tmp();
        write(root, 'docs/setup.md');
        const doc = write(root, 'AGENTS.md', '[setup](docs/setup.md#install)');
        const checker = runChecker(root, doc);
        assert.equal(checker.findings.length, 0);
        assert.equal(checker.checked, 1);
    });

    for (const target of [
        'https://example.com/x.md', 'mailto:a@b.c', '/absolute/path.md', 'docs/<placeholder>.md'
    ]) {
        test(`test_external_and_placeholder_targets_skipped[${target}]`, () => {
            const root = tmp();
            const doc = write(root, 'AGENTS.md', `[link](${target})`);
            assert.equal(runChecker(root, doc).findings.length, 0);
        });
    }
});

suite('TestAnchorLinks', () => {
    test('test_dead_anchor_is_error', () => {
        const root = tmp();
        const doc = write(root, 'AGENTS.md', '# Setup\n\n[jump](#deploy)\n');
        assert.deepEqual(cited(errors(runChecker(root, doc))), ['#deploy']);
    });

    test('test_anchor_resolves_against_slugged_heading', () => {
        const root = tmp();
        const doc = write(root, 'AGENTS.md',
            '## Running Tests — CI & Local\n\n[how](#running-tests--ci--local)\n');
        const checker = runChecker(root, doc);
        assert.equal(checker.findings.length, 0);
        assert.equal(checker.checked, 1);
    });

    test('test_duplicate_heading_suffix_accepted', () => {
        const root = tmp();
        const doc = write(root, 'AGENTS.md', '# Setup\n\ntext\n\n# Setup\n\n[second](#setup-1)\n');
        assert.equal(errors(runChecker(root, doc)).length, 0);
    });

    test('test_heading_inside_code_fence_is_no_anchor', () => {
        const root = tmp();
        const doc = write(root, 'AGENTS.md', `\
            \`\`\`bash
            # deploy
            \`\`\`
            [jump](#deploy)
            `);
        assert.deepEqual(cited(errors(runChecker(root, doc))), ['#deploy']);
    });

    test('test_setext_heading_and_html_id_are_anchors', () => {
        const root = tmp();
        const doc = write(root, 'AGENTS.md', `\
            Deploy steps
            ============
            <a name="rollback"></a>
            [a](#deploy-steps) [b](#rollback)
            `);
        assert.equal(errors(runChecker(root, doc)).length, 0);
    });

    test('test_placeholder_anchor_skipped', () => {
        const root = tmp();
        const doc = write(root, 'AGENTS.md', '[tpl](#<section>)');
        assert.equal(runChecker(root, doc).findings.length, 0);
    });
});

suite('TestGeneralizations', () => {
    test('test_quantified_claim_over_directory_is_warning', () => {
        // The observed failure: a coverage claim about a directory the
        // session never enumerated, written as if observed.
        const root = tmp();
        mkdir(root, 'src');
        const doc = write(root, 'AGENTS.md', 'Tests mirror the layout: one test file per `src/` module.\n');
        const checker = runChecker(root, doc);
        assert.equal(errors(checker).length, 0);
        assert.ok(cited(warnings(checker))[0]!.includes('one test file per'));
    });

    test('test_every_claim_over_directory_is_warning', () => {
        const root = tmp();
        mkdir(root, 'src');
        const doc = write(root, 'AGENTS.md', 'Every module in `src/` has a matching fixture.\n');
        assert.equal(warnings(runChecker(root, doc)).length, 1);
    });

    test('test_rule_is_not_a_claim', () => {
        // A stated invariant is prescriptive, not an observation to enumerate.
        const root = tmp();
        mkdir(root, 'src');
        const doc = write(root, 'AGENTS.md', 'Every new module under `src/` must ship with a test.\n');
        assert.equal(runChecker(root, doc).findings.length, 0);
    });

    // A modal makes the sentence a rule, whichever claim verb follows it.
    for (const modal of ['must', 'must not', 'should', 'shall', 'may', 'can', 'cannot', 'need to', 'needs to',
        'has to', 'have to', 'ought to', 'is to', 'are to', 'shouldn\'t']) {
        test(`test_rule_with_modal_and_claim_verb_is_not_a_claim: ${modal}`, () => {
            const root = tmp();
            mkdir(root, 'packages');
            const doc = write(root, 'AGENTS.md', `Every package under \`packages/\` ${modal} have its own README.\n`);
            assert.equal(runChecker(root, doc).findings.length, 0);
        });
    }

    test('test_modal_after_the_claim_verb_does_not_make_a_rule', () => {
        const root = tmp();
        mkdir(root, 'packages');
        const doc = write(root, 'AGENTS.md', 'Every package under `packages/` has a README that must stay short.\n');
        assert.equal(warnings(runChecker(root, doc)).length, 1);
    });

    // The directory belongs to the claim only when it stands in the clause the quantifier opens.
    for (const [name, sentence] of [
        ['a comma and a conjunction', 'Every release has a tag, and the packages are in `packages/`.'],
        ['a colon', 'Every release has a tag: the script under `packages/` sets it.'],
        ['a spaced dash', 'Every release has a tag - the script under `packages/` sets it.'],
        ['an em dash', 'Every release has a tag — the script under `packages/` sets it.']
    ] as const) {
        test(`test_directory_after_the_quantified_clause_not_judged: ${name}`, () => {
            const root = tmp();
            mkdir(root, 'packages');
            const doc = write(root, 'AGENTS.md', `${sentence}\n`);
            assert.equal(runChecker(root, doc).findings.length, 0);
        });
    }

    test('test_directory_in_the_quantified_clause_is_judged_whatever_follows', () => {
        const root = tmp();
        mkdir(root, 'packages');
        mkdir(root, 'scripts');
        const doc = write(root, 'AGENTS.md',
            'Every package has a README in `packages/`, and the release runs from `scripts/`.\n');
        const found = warnings(runChecker(root, doc));
        assert.equal(found.length, 1);
        assert.match(found[0]!.problem, /the contents of `packages\/`/);
    });

    test('test_fix_names_only_exits_that_end_the_finding', () => {
        // The sentence is reported again on every run, so "keep it" is no way out.
        const root = tmp();
        mkdir(root, 'src');
        const doc = write(root, 'AGENTS.md', 'Every module in `src/` has a matching fixture.\n');
        const fix = warnings(runChecker(root, doc))[0]!.fix;
        assert.doesNotMatch(fix, /\bkeep\b/);
        assert.match(fix, /state it as a rule/);
        assert.match(fix, /drop the quantifier/);
    });

    test('test_directory_before_the_quantifier_not_judged', () => {
        // A convention describing the directory, not a claim about its
        // contents: the quantifier scopes over "user-facing change".
        const root = tmp();
        mkdir(root, 'changes');
        const doc = write(root, 'AGENTS.md', '- `changes/` — one Markdown fragment per user-facing change.\n');
        assert.equal(warnings(runChecker(root, doc)).length, 0);
    });

    test('test_quantifier_without_directory_not_judged', () => {
        const root = tmp();
        const doc = write(root, 'AGENTS.md', 'Every release is tagged.\n');
        assert.equal(runChecker(root, doc).findings.length, 0);
    });

    test('test_directory_without_quantifier_not_judged', () => {
        const root = tmp();
        mkdir(root, 'src');
        const doc = write(root, 'AGENTS.md', 'Application code lives in `src/`.\n');
        assert.equal(warnings(runChecker(root, doc)).length, 0);
    });

    test('test_separate_sentences_do_not_pair', () => {
        // Quantifier and directory must occur in one sentence, so ordinary
        // neighbouring prose never trips the check.
        const root = tmp();
        mkdir(root, 'src');
        const doc = write(root, 'AGENTS.md', 'Handlers live in `src/`. Everything else is generated.\n');
        assert.equal(warnings(runChecker(root, doc)).length, 0);
    });

    test('test_claim_inside_code_fence_not_judged', () => {
        const root = tmp();
        mkdir(root, 'src');
        const doc = write(root, 'AGENTS.md', `\
            \`\`\`sh
            # every module in \`src/\` has a test
            ls
            \`\`\`
            `);
        assert.equal(warnings(runChecker(root, doc)).length, 0);
    });
});

suite('TestProsePointers', () => {
    test('test_dead_pointer_in_fence_comment_is_error', () => {
        // The observed failure: a commands block promising an "open question
        // below" in a doc that contains no such thing.
        const root = tmp();
        const doc = write(root, 'AGENTS.md', `\
            \`\`\`sh
            ruff check .   # assumes ruff on PATH, see open question below
            \`\`\`
            Nothing else here.
            `);
        const errs = errors(runChecker(root, doc));
        assert.equal(errs.length, 1);
        assert.ok(errs[0]!.cited.includes('see open question below'));
    });

    test('test_pointer_satisfied_across_inflection', () => {
        const root = tmp();
        const doc = write(root, 'AGENTS.md', `\
            Run lint (see open question below).

            ## Open questions
            - is ruff pinned?
            `);
        const checker = runChecker(root, doc);
        assert.equal(checker.findings.length, 0);
        assert.equal(checker.checked, 1);
    });

    test('test_form_only_phrase_not_judged', () => {
        // "the notes below" names a form, not a subject: nothing checkable.
        const root = tmp();
        const doc = write(root, 'AGENTS.md', 'Careful (see the notes below).\n');
        const checker = runChecker(root, doc);
        assert.equal(checker.findings.length, 0);
        assert.equal(checker.checked, 0);
    });

    test('test_above_direction_checked', () => {
        // The pointer's own line is not part of the region it may point at.
        const root = tmp();
        const doc = write(root, 'AGENTS.md', `\
            ## Deployment
            Ship it.

            Roll back as described, see deployment steps above.
            Also see migration steps above.
            `);
        const errs = errors(runChecker(root, doc));
        assert.equal(errs.length, 1);
        assert.ok(errs[0]!.cited.includes('migration'));
    });
});

suite('prose pointers in a long document', () => {
    test('a pointer finds what the lines below and above it hold, its own line left out', () => {
        const root = tmp();
        const doc = write(root, 'AGENTS.md', [
            'The canary runs first.',
            'See the canary rules below.', // "canary" is above and on this line, not below
            'See the rollback steps below.', // line 5
            'See the staging setup above.', // "staging" is below and on this line, not above
            'Rollback: revert the release.',
            'Staging mirrors production.',
            'See the rollback steps above.' // line 5
        ].join('\n'));
        assert.deepEqual(errors(runChecker(root, doc)).map(f => f.line), [2, 4]);
    });

    test('the document is read once, not once for each pointer', () => {
        // Sixteen thousand pointers took half a minute when each of them read the document again.
        const root = tmp();
        const doc = write(root, 'AGENTS.md', `${'See the widget below.\n'.repeat(16_000)}The widget.\n`);
        const start = performance.now();
        const checker = runChecker(root, doc);
        const seconds = (performance.now() - start) / 1000;
        assert.equal(checker.findings.length, 0);
        assert.ok(seconds < 5, `the check took ${seconds.toFixed(1)} s`);
    });
});

suite('TestShellFences', () => {
    test('test_unknown_executable_is_warning_only', () => {
        const root = tmp();
        const doc = write(root, 'AGENTS.md', `\
            \`\`\`bash
            no-such-cmd-abcxyz --flag
            \`\`\`
            `);
        const checker = runChecker(root, doc);
        assert.equal(errors(checker).length, 0);
        assert.deepEqual(cited(warnings(checker)), ['no-such-cmd-abcxyz']);
    });

    test('test_builtins_and_comments_not_which_checked', () => {
        const root = tmp();
        const doc = write(root, 'AGENTS.md', `\
            \`\`\`bash
            # no-such-cmd-abcxyz would warn outside a comment
            cd somewhere
            export FOO=1
            \`\`\`
            `);
        assert.equal(runChecker(root, doc).findings.length, 0);
    });

    test('test_placeholder_commands_skipped', () => {
        const root = tmp();
        const doc = write(root, 'AGENTS.md', `\
            \`\`\`bash
            npm run <script-name>
            \`\`\`
            `);
        assert.equal(runChecker(root, doc).findings.length, 0);
    });

    test('test_continuation_lines_not_reparsed', () => {
        // Only the first physical line of a continued command is judged;
        // continuation arguments must not be read as fresh commands.
        const root = tmp();
        const doc = write(root, 'AGENTS.md', `\
            \`\`\`bash
            echo one \\
              no-such-cmd-abcxyz
            \`\`\`
            `);
        assert.equal(runChecker(root, doc).findings.length, 0);
    });

    test('test_non_shell_fences_ignored', () => {
        const root = tmp();
        const doc = write(root, 'AGENTS.md', `\
            \`\`\`python
            npm run missing
            \`\`\`
            `);
        assert.equal(runChecker(root, doc).findings.length, 0);
    });

    test('test_dollar_prompt_prefix_stripped', () => {
        const root = tmp();
        write(root, 'package.json', '{"scripts": {"build": "x"}}');
        const doc = write(root, 'AGENTS.md', `\
            \`\`\`sh
            $ npm run build
            \`\`\`
            `);
        assert.equal(errors(runChecker(root, doc)).length, 0);
    });

    test('test_interpreter_script_argument_checked', () => {
        const root = tmp();
        mkdir(root, 'scripts');
        const doc = write(root, 'AGENTS.md', `\
            \`\`\`bash
            python3 scripts/gone.py --flag
            \`\`\`
            `);
        assert.ok(cited(errors(runChecker(root, doc))).includes('scripts/gone.py'));
    });

    test('test_dot_slash_invocation_checked', () => {
        const root = tmp();
        const doc = write(root, 'AGENTS.md', `\
            \`\`\`bash
            ./bootstrap.sh
            \`\`\`
            `);
        assert.ok(cited(errors(runChecker(root, doc))).includes('./bootstrap.sh'));
    });

    test('test_extensionless_dot_slash_command_still_checked', () => {
        // In command position `./name` is an executable claim, so the
        // leniency for prose tokens does not apply.
        const root = tmp();
        const doc = write(root, 'AGENTS.md', `\
            \`\`\`bash
            ./bootstrap
            \`\`\`
            `);
        assert.ok(cited(errors(runChecker(root, doc))).includes('./bootstrap'));
    });

    test('test_compound_commands_split_and_env_prefix_dropped', () => {
        const root = tmp();
        write(root, 'package.json', '{"scripts": {"build": "x"}}');
        const doc = write(root, 'AGENTS.md', `\
            \`\`\`bash
            cd pkg && NODE_ENV=production npm run deploy
            \`\`\`
            `);
        assert.ok(cited(errors(runChecker(root, doc))).includes('npm run deploy'));
    });
});

suite('TestRunnerChecks', () => {
    test('test_missing_npm_script_with_suggestion', () => {
        const root = tmp();
        write(root, 'package.json', '{"scripts": {"build": "x"}}');
        const doc = write(root, 'AGENTS.md', 'Run `npm run bild`.');
        const errs = errors(runChecker(root, doc));
        assert.deepEqual(cited(errs), ['npm run bild']);
        assert.ok(errs[0]!.problem.includes('build')); // the closest existing name is offered
    });

    test('test_npm_test_resolves_to_test_script', () => {
        const root = tmp();
        write(root, 'package.json', '{"scripts": {"build": "x"}}');
        const doc = write(root, 'AGENTS.md', 'Run `npm test` before pushing.');
        assert.deepEqual(cited(errors(runChecker(root, doc))), ['npm test']);
    });

    test('test_yarn_and_pnpm_share_the_npm_check', () => {
        const root = tmp();
        write(root, 'package.json', '{"scripts": {"build": "x"}}');
        const doc = write(root, 'AGENTS.md', 'Use `yarn run gone` or `pnpm run gone`.');
        assert.equal(errors(runChecker(root, doc)).length, 2);
    });

    test('test_npm_without_manifest_is_warning', () => {
        const root = tmp();
        const doc = write(root, 'AGENTS.md', 'Run `npm run build`.');
        const checker = runChecker(root, doc);
        assert.equal(errors(checker).length, 0);
        assert.equal(warnings(checker).length, 1);
    });

    test('test_npm_start_shorthand_checked', () => {
        const root = tmp();
        write(root, 'package.json', '{"scripts": {"build": "x"}}');
        const doc = write(root, 'AGENTS.md', 'Run `npm start` to serve.');
        assert.deepEqual(cited(errors(runChecker(root, doc))), ['npm start']);
    });

    test('test_npm_workspace_flag_resolves_in_workspace', () => {
        const root = tmp();
        write(root, 'package.json', '{"scripts": {"build": "x"}}');
        write(root, 'examples/package.json', '{"name": "examples", "scripts": {"start": "vite"}}');
        const doc = write(root, 'AGENTS.md', 'Run `npm run start -w examples` to serve the examples.');
        assert.equal(runChecker(root, doc).findings.length, 0);
    });

    test('test_npm_workspace_missing_script_is_error', () => {
        // The root manifest has the script: the error proves that resolution
        // happens against the named workspace, not the root.
        const root = tmp();
        write(root, 'package.json', '{"scripts": {"start": "x"}}');
        write(root, 'examples/package.json', '{"name": "examples", "scripts": {"build": "x"}}');
        const doc = write(root, 'AGENTS.md', 'Run `npm run start -w examples`.');
        const errs = errors(runChecker(root, doc));
        assert.deepEqual(cited(errs), ['npm run start']);
        assert.ok(errs[0]!.problem.includes('examples'));
    });

    test('test_workspace_resolved_by_package_name', () => {
        const root = tmp();
        write(root, 'packages/web/package.json', '{"name": "@app/web", "scripts": {"dev": "vite"}}');
        const doc = write(root, 'AGENTS.md', 'Run `npm run dev --workspace=@app/web`.');
        assert.equal(runChecker(root, doc).findings.length, 0);
    });

    test('test_unresolvable_workspace_is_skipped', () => {
        // An npm or pnpm workspace that cannot be located suppresses the
        // check instead of judging the script against the wrong manifest,
        // and the skip is recorded for --verbose.
        const root = tmp();
        write(root, 'package.json', '{"scripts": {"build": "x"}}');
        const doc = write(root, 'AGENTS.md', 'Run `npm run gone -w mystery`.');
        const checker = runChecker(root, doc);
        assert.equal(checker.findings.length, 0);
        assert.equal(checker.skipped.length, 1);
        assert.ok(checker.skipped[0]!.token.includes('mystery'));
    });

    test('test_workspace_outside_the_repository_not_judged', () => {
        // An absolute path, or one that climbs with `..`, names a manifest
        // that is no part of what the docs describe. It is not read, and so
        // no message prints a script name from it.
        const dir = tmp();
        const root = mkdir(dir, 'repo');
        write(root, 'package.json', '{"scripts": {"build": "x"}}');
        const other = path.dirname(write(dir, 'other/package.json', '{"name": "o", "scripts": {"deploy-eu": "x"}}'));
        const doc = write(root, 'AGENTS.md', `Run \`npm run deploy -w ../other\` or \`pnpm -F ${other} run deploy\`.`);
        const checker = runChecker(root, doc);
        assert.equal(checker.findings.length, 0);
        assert.deepEqual(checker.skipped.map(skip => skip.token), ['npm … ../other', `pnpm … ${other}`]);
        // Yarn's value is a name, never a path: one that matches no package stays an error.
        const yarn = write(root, 'YARN.md', 'Run `yarn workspace ../other run deploy`.');
        const errs = errors(runChecker(root, yarn));
        assert.deepEqual(cited(errs), ['yarn workspace ../other']);
        assert.ok(!errs[0]!.problem.includes('deploy-eu'));
    });

    test('test_all_workspaces_flag_skipped', () => {
        const root = tmp();
        write(root, 'package.json', '{"scripts": {"build": "x"}}');
        const doc = write(root, 'AGENTS.md', 'Run `npm run gone --workspaces`.');
        assert.equal(runChecker(root, doc).findings.length, 0);
    });

    test('test_if_present_flag_suppresses_check', () => {
        const root = tmp();
        write(root, 'package.json', '{"scripts": {"build": "x"}}');
        const doc = write(root, 'AGENTS.md', 'Run `npm run gone --if-present`.');
        assert.equal(runChecker(root, doc).findings.length, 0);
    });

    test('test_yarn_workspace_run_form_checked', () => {
        const root = tmp();
        write(root, 'pkg/package.json', '{"name": "pkg", "scripts": {"build": "x"}}');
        const doc = write(root, 'AGENTS.md',
            'Use `yarn workspace pkg run build` then `yarn workspace pkg run gone`.');
        assert.deepEqual(cited(errors(runChecker(root, doc))), ['yarn run gone']);
    });

    test('test_yarn_workspace_bare_script_form_checked', () => {
        // Yarn allows omitting `run`; the short form is covered too.
        const root = tmp();
        write(root, 'pkg/package.json', '{"name": "pkg", "scripts": {"build": "x"}}');
        const doc = write(root, 'AGENTS.md', 'Use `yarn workspace pkg build`.');
        const checker = runChecker(root, doc);
        assert.equal(checker.findings.length, 0);
        assert.equal(checker.checked, 1);
    });

    test('test_yarn_workspace_bare_unknown_script_is_warning', () => {
        // The short form may also target a binary, and binaries may not be
        // installed here, so an unknown name warns instead of failing.
        const root = tmp();
        write(root, 'pkg/package.json', '{"name": "pkg", "scripts": {"build": "x"}}');
        const doc = write(root, 'AGENTS.md', 'Use `yarn workspace pkg no-such-cmd-abcxyz`.');
        const checker = runChecker(root, doc);
        assert.equal(errors(checker).length, 0);
        assert.deepEqual(cited(warnings(checker)), ['yarn workspace pkg no-such-cmd-abcxyz']);
        // The warning fails the run under --strict: the fix says what ends it there, not "ignore".
        assert.doesNotMatch(warnings(checker)[0]!.fix, /\bignore\b/i);
        assert.match(warnings(checker)[0]!.fix, /--strict/);
    });

    test('test_yarn_workspace_bare_binary_not_judged', () => {
        // A run-less token that resolves as an installed binary is yarn's
        // other meaning of the shorthand: clean, not a dead script.
        const root = tmp();
        write(root, 'pkg/package.json', '{"name": "pkg", "scripts": {"build": "x"}}');
        write(root, 'node_modules/.bin/tsc');
        const doc = write(root, 'AGENTS.md', 'Use `yarn workspace pkg tsc`.');
        assert.equal(runChecker(root, doc).findings.length, 0);
    });

    test('test_yarn_builtin_after_workspace_not_judged', () => {
        const root = tmp();
        write(root, 'pkg/package.json', '{"name": "pkg", "scripts": {"build": "x"}}');
        const doc = write(root, 'AGENTS.md', 'Use `yarn workspace pkg add lodash`.');
        assert.equal(runChecker(root, doc).findings.length, 0);
    });

    test('test_yarn_nonexistent_workspace_is_error', () => {
        // `yarn workspace nonexistent-package build` once passed silently,
        // because unresolvable workspaces were skipped. The positional value
        // is a workspace name, so a dead one is an error.
        const root = tmp();
        write(root, 'pkg/package.json', '{"name": "pkg", "scripts": {"build": "x"}}');
        const doc = write(root, 'AGENTS.md', 'Run `yarn workspace nonexistent-package build`.');
        assert.deepEqual(cited(errors(runChecker(root, doc))), ['yarn workspace nonexistent-package']);
    });

    test('test_pnpm_filter_resolves_workspace', () => {
        const root = tmp();
        write(root, 'packages/cli/package.json', '{"name": "cli", "scripts": {"test": "x"}}');
        const doc = write(root, 'AGENTS.md', 'Run `pnpm --filter cli test` then `pnpm --filter cli run gone`.');
        assert.deepEqual(cited(errors(runChecker(root, doc))), ['pnpm run gone']);
    });

    test('test_make_target_checked', () => {
        const root = tmp();
        write(root, 'Makefile', 'build:\n\ttrue\n');
        const doc = write(root, 'AGENTS.md', 'Run `make build` then `make deploy`.');
        assert.deepEqual(cited(errors(runChecker(root, doc))), ['make deploy']);
    });

    test('test_make_without_makefile_is_warning', () => {
        const root = tmp();
        const doc = write(root, 'AGENTS.md', 'Run `make build` first.');
        const checker = runChecker(root, doc);
        assert.equal(errors(checker).length, 0);
        assert.deepEqual(cited(warnings(checker)), ['make build']);
    });

    test('test_make_flags_and_var_assignments_skipped', () => {
        const root = tmp();
        write(root, 'Makefile', 'build:\n\ttrue\n');
        const doc = write(root, 'AGENTS.md', 'Run `make -j4 VERBOSE=1 build`.');
        assert.equal(runChecker(root, doc).findings.length, 0);
    });

    test('test_just_recipe_checked', () => {
        const root = tmp();
        write(root, 'justfile', 'default:\n\techo hi\n');
        const doc = write(root, 'AGENTS.md', 'Run `just deploy` to ship.');
        assert.deepEqual(cited(errors(runChecker(root, doc))), ['just deploy']);
    });
});

suite('TestAdrLifecycle', () => {
    function adr(root: string, frontmatter: string): string {
        const file = path.join(root, 'docs/adr/0001-decision.md');
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, `---\n${frontmatter}\n---\n`);
        return file;
    }

    test('test_superseded_without_edge_is_error', () => {
        const root = tmp();
        const doc = adr(root, 'status: superseded');
        assert.deepEqual(cited(errors(runChecker(root, doc))), ['status: superseded']);
    });

    test('test_edge_without_superseded_status_is_error', () => {
        const root = tmp();
        write(root, 'docs/adr/0002-next.md');
        const doc = adr(root, 'status: accepted\nsuperseded-by: 0002-next');
        assert.deepEqual(cited(errors(runChecker(root, doc))), ['superseded-by: 0002-next']);
    });

    test('test_dead_superseded_by_target_is_error', () => {
        const root = tmp();
        const doc = adr(root, 'status: superseded\nsuperseded-by: ADR-9');
        assert.ok(cited(errors(runChecker(root, doc))).includes('superseded-by: ADR-9'));
    });

    test('test_consistent_supersession_is_clean', () => {
        const root = tmp();
        write(root, 'docs/adr/0002-next.md');
        const doc = adr(root, 'status: superseded\nsuperseded-by: ADR-2');
        assert.equal(runChecker(root, doc).findings.length, 0);
    });

    test('test_nonstandard_status_is_warning', () => {
        const root = tmp();
        const doc = adr(root, 'status: rejected');
        const checker = runChecker(root, doc);
        assert.equal(errors(checker).length, 0);
        assert.deepEqual(cited(warnings(checker)), ['status: rejected']);
    });
});

suite('TestAdrRefsInRootDocs', () => {
    function repo(): string {
        const root = tmp();
        write(root, 'docs/adr/0001-a.md', '---\nstatus: accepted\n---\n');
        write(root, 'docs/adr/0002-b.md', '---\nstatus: superseded\nsuperseded-by: 0003-c\n---\n');
        write(root, 'docs/adr/0003-c.md', '---\nstatus: proposed\n---\n');
        return root;
    }

    test('test_statuses_gate_citations', () => {
        const root = repo();
        const doc = write(root, 'AGENTS.md', 'Follow ADR-1 and ADR-2; ADR-3 and ADR-9 too.');
        const checker = runChecker(root, doc);
        assert.deepEqual(cited(errors(checker)), ['ADR-2', 'ADR-9']);
        assert.deepEqual(cited(warnings(checker)), ['ADR-3']);
    });

    test('test_only_root_instruction_files_are_gated', () => {
        const root = repo();
        const doc = write(root, 'docs/guide.md', 'Historical context: ADR-2.');
        assert.equal(runChecker(root, doc).findings.length, 0);
    });

    test('test_no_adr_dir_means_no_check', () => {
        const root = tmp();
        const doc = write(root, 'AGENTS.md', 'We should write ADR-1 someday.');
        assert.equal(runChecker(root, doc).findings.length, 0);
    });
});

suite('TestFrontmatterBodyBoundary', () => {
    test('test_body_checks_start_after_frontmatter', () => {
        const root = tmp();
        const doc = write(root, 'docs/guide.md', `\
            ---
            related: docs/gone.md
            ---
            See [real](guide.md).
            `);
        // The frontmatter value is not a body reference; the self-link resolves.
        const checker = runChecker(root, doc);
        assert.equal(checker.findings.length, 0);
        assert.equal(checker.checked, 1);
    });
});
