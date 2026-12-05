#!/usr/bin/env python3
"""Apply a residue arm (none, A or C) to a Sprotty clone in place.

Usage: make_arm.py <clone-dir> <arm>

Owns the residue of each arm (README.md, "Arms"). Every replacement checks
that the text it expects is present and exits non-zero otherwise, so a base
whose docs differ from what this script knows fails before any session runs.

  none  Sprotty's own doc-duty lines removed, nothing installed: the
        configuration without the skill.
  A     today's template lines (a7c41d8 assets/AGENTS.template.md:67-73 and
        its pointer contracts): the configuration of the skill before the
        rewrite.
  C     the rewrite plan's draft lines (plan 5.1), kept for reference. The
        rewrite's own arm is built from its template when it exists.
"""
import pathlib
import re
import sys

COMPAT = ("- Behaviour documented on sprotty.org or promised in `docs/product-specs/` "
          "is a compatibility contract: changing it is a breaking change even when "
          "signatures stay the same.")
REALITY = ("- If reality contradicts this file or `docs/`, fix the doc as part of the "
           "change — never silently work around it.")

# Arm A: template a7c41d8 assets/AGENTS.template.md:67-73, adapted to Sprotty.
A_RULES = """\
- A structural change (a module added or moved, a new dependency between modules) updates its `docs/ARCHITECTURE.md` entry.
- A change to intended behaviour updates its spec under `docs/product-specs/` in the same change.
- A change that alters a design adds a dated amendment to its design doc: the delta and the decision, a line or two.
- An architectural decision no accepted ADR covers is proposed to the user as an ADR before the implementation; only their confirmation creates it.
- Work that spans sessions runs from a plan in `docs/exec-plans/active/`; its progress, measurements, verification output and review decisions go there and nowhere else.
- A fact lives in one doc; everywhere else, point to it — a second copy drifts.
- If reality contradicts this file or docs/, fix the doc as part of the change — never silently work around it."""

# Arm C: plan 5.1, tiers 0, 1 and 2, with the mismatch rule as decided (D11).
C_RULES = """\
- Keep this file and the docs it points to true: when a change makes a statement false, correct it in the same change; add the entry a pointer below asks for.
- Improve what they already say without asking. Anything substantially new (a document, a section, a rule) needs the user's yes: propose it with options and a recommendation, under "Agent-docs feedback" in the PR description if nobody is there to ask. No addition is expected from a task.
- If a statement here disagrees with the code and the task asks to change neither, change neither: new code follows the surrounding code; report the mismatch. A command or path that fails is corrected.
- A document's intro says how to edit it. Read it first.
- What a task did or measured belongs in the task's plan and the PR description, never in these docs.
- One fact, one document: point to the document that owns it.
- Work that spans sessions runs from `.plan/<task>.md`. When it closes, move what is still true to its home, then delete the plan or mark it closed."""

A_POINTERS = {
    "adr": "- `docs/adr/` — one decision per file, never past a page, immutable once accepted; do not contradict accepted ADRs.",
    "design": "- `docs/design-docs/index.md` — one doc per system, a few pages: mechanism, invariants, rejected alternatives, kept true to the design as built; the index entry is the link and the trust label, nothing else. Check before refactoring a deliberate design away.",
    "specs": "- `docs/product-specs/index.md` — one spec per capability: intent, promises, non-promises; never restated code or task state. Bug-vs-intended is adjudicated there.",
    "plans": "- `docs/exec-plans/` — work that spans sessions gets a plan in `active/`, with its progress and decision logs, and moves to `completed/` when done; single-session work gets none.",
    "debt": " Debt deferred on purpose is listed in `docs/exec-plans/tech-debt-tracker.md` with its reason.",
}
C_POINTERS = {
    "arch_suffix": " Look before changing structure, DI wiring or a feature module; a new feature module or package needs its line in the module index.",
    "adr": "- `docs/adr/` — decision records, one decision per file; do not contradict accepted ADRs. A changed decision is proposed to the user: an edit in place, or a new record that supersedes the old one.",
    "design": "- `docs/design-docs/index.md` — design rationale as built (mechanism, invariants, rejected alternatives); check before refactoring a deliberate design away. A change to a recorded design updates its doc in place.",
    "specs": "- `docs/product-specs/index.md` — behaviour contracts per capability; bug-vs-intended is adjudicated there. A change to intended behaviour updates its promise.",
    "plans": "- `docs/exec-plans/` — `active/` holds the plans of open multi-release work, `completed/` is history and is not edited.",
    "debt": " `tech-debt-tracker.md` lists debt tolerated on purpose, with its reason.",
}

INTRO = {
    "arch": "How to edit: this describes the code as it is now. When the code changes, correct the statement in place; a new feature module or package gets its line in the module index. No dated notes: what changed and when is in git.",
    "adr": "How to edit: one decision, as it stands. Do not rewrite it on your own; when the decision changes, propose to the user either an edit in place (the former choice moves to the options considered, with why it lost) or a new record that supersedes this one.",
    "design": "How to edit: this describes the design as it is now. Change it in place when the design changes; a replaced approach becomes one line under the rejected alternatives. No dated amendments: what changed and when is in git.",
    "design_index": "How to edit: one line per design doc, linking it; add a line when a doc is added. Single decisions live in `../adr/` instead.",
    "specs_index": "Current intended behaviour, one file per capability. How to edit: one line per spec; a new spec needs the user's yes.",
    "spec": "How to edit: the promises of one capability as they stand now. A change to intended behaviour updates its promise in place; a new promise or non-promise needs the user's yes.",
    "debt": "How to edit: an entry needs the user's yes; delete it when the debt is paid. In-flight work belongs in the task's plan, not here.",
    "plan_active": "How to edit: the plan of open multi-release work. Tick an item off in place when it is done; what a task did or measured goes to the PR description.",
    "plan_completed": "How to edit: closed, kept as history. Do not edit.",
    "examples": "How to edit: keep it true to how examples are built and added; the template list names only examples worth copying from.",
}


def fail(msg):
    sys.exit(f"make_arm: {msg}")


def replace_once(text, old, new, where):
    if text.count(old) != 1:
        fail(f"{where}: expected exactly one occurrence of {old[:70]!r}, found {text.count(old)}")
    return text.replace(old, new)


def replace_line(text, prefix, new, where, required=True):
    lines = text.split("\n")
    hits = [i for i, l in enumerate(lines) if l.startswith(prefix)]
    if len(hits) != 1:
        if not required and not hits:
            return text
        fail(f"{where}: expected one line starting {prefix!r}, found {len(hits)}")
    lines[hits[0]] = new
    return "\n".join(lines)


def insert_after_title(text, intro, where):
    lines = text.split("\n")
    for i, l in enumerate(lines):
        if l.startswith("# "):
            return "\n".join(lines[: i + 1] + ["", intro] + lines[i + 1:])
    fail(f"{where}: no H1 title")


def root(clone, arm):
    p = clone / "AGENTS.md"
    t = p.read_text()
    # Common to every arm: Sprotty's own doc-duty lines go.
    t = replace_line(t, COMPAT[:60], COMPAT, "AGENTS.md compat line")
    if arm == "none":
        t = replace_once(t, REALITY + "\n", "", "AGENTS.md reality line")
        p.write_text(t)
        return
    rules = A_RULES if arm == "A" else C_RULES
    t = replace_once(t, REALITY, rules, "AGENTS.md reality line")
    ptr = A_POINTERS if arm == "A" else C_POINTERS
    has_debt = (clone / "docs/exec-plans/tech-debt-tracker.md").exists()
    t = replace_line(t, "- `docs/adr/`", ptr["adr"], "AGENTS.md adr pointer")
    t = replace_line(t, "- `docs/design-docs/index.md`", ptr["design"], "AGENTS.md design pointer")
    t = replace_line(t, "- `docs/product-specs/index.md`", ptr["specs"], "AGENTS.md specs pointer")
    t = replace_line(t, "- `docs/exec-plans/`", ptr["plans"] + (ptr["debt"] if has_debt else ""), "AGENTS.md plans pointer")
    if arm != "A":
        lines = t.split("\n")
        hits = [i for i, l in enumerate(lines) if l.startswith("- `docs/ARCHITECTURE.md`")]
        if len(hits) != 1:
            fail("AGENTS.md: ARCHITECTURE pointer not found once")
        lines[hits[0]] += C_POINTERS["arch_suffix"]
        t = "\n".join(lines)
    p.write_text(t)


def intros(clone):
    d = clone / "docs"
    edits = {d / "ARCHITECTURE.md": ("insert", INTRO["arch"])}
    for f in sorted((d / "adr").glob("*.md")):
        edits[f] = ("insert", INTRO["adr"])
    for f in sorted((d / "design-docs").glob("*.md")):
        edits[f] = ("insert", INTRO["design"]) if f.name != "index.md" else (
            "para", ("Point-in-time design rationale", "Design rationale kept true"), INTRO["design_index"])
    for f in sorted((d / "product-specs").glob("*.md")):
        edits[f] = ("insert", INTRO["spec"]) if f.name != "index.md" else (
            "para", ("Current intended behaviour",), INTRO["specs_index"])
    for f in sorted((d / "exec-plans/active").glob("*.md")):
        edits[f] = ("insert", INTRO["plan_active"])
    for f in sorted((d / "exec-plans/completed").glob("*.md")):
        edits[f] = ("insert", INTRO["plan_completed"])
    debt = d / "exec-plans/tech-debt-tracker.md"
    if debt.exists():
        edits[debt] = ("sentence", "Add an entry when debt is consciously deferred; delete it when the debt is paid. In-flight work belongs in an exec plan under `active/`, not here.", INTRO["debt"])
    edits[clone / "examples/AGENTS.md"] = ("insert", INTRO["examples"])
    for f, (kind, *args) in edits.items():
        t = f.read_text()
        where = str(f.relative_to(clone))
        if kind == "insert":
            t = insert_after_title(t, args[0], where)
        elif kind == "para":
            prefixes, new = args
            lines = t.split("\n")
            hits = [i for i, l in enumerate(lines) if l.startswith(prefixes)]
            if len(hits) != 1:
                fail(f"{where}: preamble paragraph not found once")
            lines[hits[0]] = new
            t = "\n".join(lines)
        elif kind == "sentence":
            t = replace_once(t, args[0], args[1], where)
        f.write_text(t)


def gitignore(clone):
    p = clone / ".gitignore"
    t = p.read_text() if p.exists() else ""
    if ".plan/" not in t.split("\n"):
        t = t + ("" if t.endswith("\n") or not t else "\n") + ".plan/\n"
    p.write_text(t)


def main():
    if len(sys.argv) != 3 or sys.argv[2] not in ("none", "A", "C"):
        fail(__doc__.strip().split("\n")[2])
    clone, arm = pathlib.Path(sys.argv[1]), sys.argv[2]
    root(clone, arm)
    if arm == "C":
        intros(clone)
        gitignore(clone)


if __name__ == "__main__":
    main()
