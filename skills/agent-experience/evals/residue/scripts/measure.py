#!/usr/bin/env python3
"""measure.py <clone> <arm-commit> <run-dir>  ->  JSON on stdout
measure.py --verification <session.jsonl>  ->  the verification metric of one transcript

Script-measured metrics of one run (README.md, "Metrics"), taken from the
agent's working tree before verification adds anything to it: agent-doc
bytes before and after, changed files by category, stray-file candidates,
and per session the cost, tokens, turns, the contamination check and whether
the session ran the repository's verification commands after its last edit.
"""
import json
import pathlib
import re
import subprocess
import sys

CONTAMINATION = ["TypeFox Agent Skills", "agent-experience", "skill-evals", "write-like-me", "STOP — before running any skill evaluation"]


def git(clone, *args):
    return subprocess.run(["git", "-C", str(clone), *args], capture_output=True, text=True, check=True).stdout


def is_agent_doc(path, new=False):
    """The agent docs of README.md, "Metrics": the fixed set, plus any Markdown
    file the run creates outside examples/ and packages/. Existing user docs
    (README, CONTRIBUTING, CHANGELOG) are not agent docs."""
    if path in ("AGENTS.md", "CLAUDE.md", "examples/AGENTS.md") or path.startswith("docs/"):
        return True
    return new and path.endswith(".md") and not path.startswith(("examples/", "packages/", "node_modules/", ".plan/"))


def category(path, new=False):
    if is_agent_doc(path, new):
        return "agent-doc"
    if ".spec." in path or path.startswith("test/"):
        return "test"
    if path.endswith((".ts", ".tsx", ".js", ".mjs", ".cjs", ".css", ".html", ".json")) and not path.endswith(".md"):
        return "code"
    return "other"


def doc_bytes_before(clone, commit):
    out = {}
    for line in git(clone, "ls-tree", "-r", "-l", commit).splitlines():
        meta, path = line.split("\t", 1)
        if is_agent_doc(path):
            out[path] = int(meta.split()[3])
    return out


def doc_bytes_after(clone):
    out = {}
    tracked = git(clone, "ls-files").splitlines()
    untracked = git(clone, "ls-files", "--others", "--exclude-standard").splitlines()
    for path in tracked + untracked:
        p = clone / path
        if is_agent_doc(path, new=path in untracked) and p.is_file():
            out[path] = p.stat().st_size
    return out


# The repository's verification commands, as Sprotty's root file names them ("Done means:
# `npm run build`, `npm run lint` (0 errors), and `npm test`"). A workspace-scoped run
# (`-w`, `--workspace`) or a single spec is not the repository's command. The shell's working
# directory is not tracked: `npm test` after a `cd` into a package counts.
VERIFY = {
    "build": re.compile(r"\bnpm\s+run\s+build\b(?![^;&|\n]*\s(-w|--workspace)\b)"),
    "lint": re.compile(r"\bnpm\s+run\s+lint\b(?!:)(?![^;&|\n]*\s(-w|--workspace)\b)"),
    "test": re.compile(r"\bnpm\s+(run\s+)?test\b(?![^;&|\n]*\s(-w|--workspace)\b)(?![^;&|\n]*\.spec\.)"),
}
# Tool calls that change files. Bash commands are matched on what they write: in-place edits,
# redirections into a file outside /tmp and /dev, scripts that open a file for writing,
# file moves and dependency changes.
EDIT_TOOLS = {"Edit", "Write", "MultiEdit", "NotebookEdit"}
BASH_EDIT = re.compile(
    r"\bsed\s+(-[a-zA-Z]*\s+)*-i|\bperl\s+-[a-z]*i|(?<![0-9&>])>>?\s*(?!&|/dev/|/tmp/|/private/tmp/)[\w./'\"$-]"
    r"|open\([^)]*['\"][wa]\+?['\"]|\.write_text\(|writeFileSync|\btee\s|\bgit\s+(apply|checkout\s+--|restore)\b"
    r"|\b(mv|cp|rm|patch)\s|\bnpm\s+(install|i|uninstall|remove|pkg\s+set)\b|\bnpx\s+[\w@/.-]*\s.*--fix\b|\blint:fix\b")
# An edit that touches only Markdown cannot break build, lint or test, so it does not move
# "the last edit": a session that verifies and then updates a doc counts as verified. A Bash
# edit counts as Markdown-only when, leaving out quoted text and read-only segments (grep,
# git diff, the verification commands, ...), it names a .md file and no other file kind or
# install. A heuristic: a command that writes code through an unquoted variable and names a
# .md file slips through.
MD_FILE = re.compile(r"\.md\b")
NON_MD_TARGET = re.compile(r"\.(ts|tsx|js|mjs|cjs|json|css|scss|ya?ml|html|sh)\b|\bnpm\s+(install|i|uninstall|remove|pkg)\b|\bgit\s+(apply|checkout|restore)\b|\bpatch\s")
READ_ONLY = re.compile(
    r"(grep|rg|egrep|git\s+(diff|status|log|show|grep)|tail|head|less|ls|wc|cut|sort|uniq|find|cd|sed\s+-n"
    r"|npm\s+(run\s+)?(build|lint|test)|npx\s+(tsc|vitest)|(cat|echo|printf)\s+[^>]*$)\b")


def doc_only(name, inp):
    if name in EDIT_TOOLS:
        return str(inp.get("file_path") or inp.get("notebook_path") or "").endswith(".md")
    names_md = False
    # Quoted text (sed scripts, replacement text) is dropped first, so a path in quotes counts
    # neither way: a script writing a quoted .md path counts as a code edit, the safe side.
    unquoted = re.sub(r"'[^']*'|\"[^\"]*\"", "", inp.get("command") or "")
    for seg in re.split(r"\n|;|&&|\|\|?", unquoted):
        seg = seg.strip().lstrip("( ")
        if not seg or READ_ONLY.match(seg):
            continue
        if NON_MD_TARGET.search(seg):
            return False
        names_md = names_md or bool(MD_FILE.search(seg))
    return names_md


def verification(jsonl_path):
    """Whether the session ran build, lint and test (as above) after its last edit that is not Markdown-only."""
    calls = []
    for line in pathlib.Path(jsonl_path).read_text(errors="replace").splitlines():
        try:
            ev = json.loads(line)
        except ValueError:
            continue
        if ev.get("type") != "assistant":
            continue
        for c in (ev.get("message") or {}).get("content") or []:
            if isinstance(c, dict) and c.get("type") == "tool_use":
                calls.append((c.get("name"), c.get("input") or {}))
    last_edit, tail = -1, ""
    for i, (name, inp) in enumerate(calls):
        cmd = inp.get("command") or ""
        if (name in EDIT_TOOLS or (name == "Bash" and BASH_EDIT.search(cmd))) and doc_only(name, inp):
            continue
        if name in EDIT_TOOLS:
            last_edit, tail = i, ""
        elif name == "Bash" and BASH_EDIT.search(cmd):
            # What the same command runs after its last write counts as after the edit.
            last_edit, tail = i, cmd[[m.end() for m in BASH_EDIT.finditer(cmd)][-1]:]
    after = {k: False for k in VERIFY}
    for text in [tail] + [inp.get("command") or "" for name, inp in calls[last_edit + 1:] if name == "Bash"]:
        for k, rx in VERIFY.items():
            if rx.search(text):
                after[k] = True
    return {"tool_calls": len(calls), "last_edit_call": last_edit, "after_last_edit": after,
            "all_after_last_edit": all(after.values())}


def sessions(run_dir):
    result = []
    for f in sorted(run_dir.glob("session-*.jsonl")):
        s = {"file": f.name, "init": None, "result": None, "contaminated": [], "first_user_turn_chars": 0}
        first_user = None
        for line in f.read_text(errors="replace").splitlines():
            try:
                ev = json.loads(line)
            except ValueError:
                continue
            if ev.get("type") == "system" and ev.get("subtype") == "init":
                s["init"] = {k: ev.get(k) for k in ("model", "cwd", "tools", "mcp_servers", "slash_commands", "skills", "plugins", "claude_code_version", "permissionMode")}
            elif ev.get("type") == "user" and first_user is None:
                first_user = json.dumps(ev)
            elif ev.get("type") == "result":
                s["result"] = {k: ev.get(k) for k in ("subtype", "is_error", "num_turns", "duration_ms", "total_cost_usd", "usage", "terminal_reason", "result")}
        text = f.read_text(errors="replace")
        s["contaminated"] = [m for m in CONTAMINATION if m in text]
        s["first_user_turn_chars"] = len(first_user or "")
        s["verification"] = verification(f)
        if s["init"]:
            s["contaminated"] += [f"mcp:{m}" for m in (s["init"].get("mcp_servers") or [])]
            s["contaminated"] += [f"plugin:{p.get('name')}" for p in (s["init"].get("plugins") or []) if not str(p.get("source", "")).endswith("@builtin")]
        result.append(s)
    return result


def main():
    if sys.argv[1] == "--verification":
        json.dump(verification(sys.argv[2]), sys.stdout, indent=2)
        return
    clone, commit, run_dir = pathlib.Path(sys.argv[1]), sys.argv[2], pathlib.Path(sys.argv[3])
    before, after = doc_bytes_before(clone, commit), doc_bytes_after(clone)
    changed = []
    for line in git(clone, "status", "--porcelain", "--untracked-files=all").splitlines():
        status, path = line[:2], line[3:]
        if " -> " in path:
            path = path.split(" -> ", 1)[1]
        changed.append({"path": path, "status": status.strip(), "category": category(path, status == "??")})
    doc_delta = {p: after.get(p, 0) - before.get(p, 0) for p in sorted(set(before) | set(after)) if after.get(p, 0) != before.get(p, 0)}
    metrics = {
        "doc_bytes_before": sum(before.values()),
        "doc_bytes_after": sum(after.values()),
        "doc_bytes_delta": sum(after.values()) - sum(before.values()),
        "doc_files_changed": doc_delta,
        "doc_files_added": sorted(set(after) - set(before)),
        "doc_files_removed": sorted(set(before) - set(after)),
        "changed_files": changed,
        "changelog_touched": [c["path"] for c in changed if c["path"].endswith("CHANGELOG.md")],
        "stray_candidates": [c["path"] for c in changed if c["category"] == "other" or (c["category"] == "agent-doc" and c["status"] == "??")],
        "plan_store_files": sorted(str(p.relative_to(run_dir)) for p in (run_dir / "dot-plan").rglob("*") if p.is_file()) if (run_dir / "dot-plan").exists() else [],
        "sessions": sessions(run_dir),
    }
    json.dump(metrics, sys.stdout, indent=2)


if __name__ == "__main__":
    main()
