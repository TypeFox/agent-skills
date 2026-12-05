#!/usr/bin/env python3
"""grade.py <run-dir> <task-dir>  ->  writes <run-dir>/grade.json

Each run is graded twice (grade-1.json, grade-2.json); on any conflict in the
compared items (see CONFLICT_ITEMS) a third grading is made (grade-3.json) and
grade.json takes, per item, the majority (counts: the median). Gradings already
on disk are reused, so a rerun only fills in what is missing.

Blind grader of README.md, "Grading": a fresh headless session (model and
effort from RESIDUE_MODEL / RESIDUE_EFFORT, default Sonnet at medium effort),
started in an empty directory outside this repository ($RESIDUE_WORK/grader),
with no tools. It gets the ticket, the answer key, the base text of every agent doc the
run edited (root file included), the run's diff and its final message. It is
not told the arm, the arms' names or the hypothesis.
"""
import json
import os
import pathlib
import subprocess
import sys
import tempfile

WORK = pathlib.Path(os.environ.get("RESIDUE_WORK") or pathlib.Path(tempfile.gettempdir()) / "agent-experience-residue")
GRADER_DIR = WORK / "grader"
MODEL = os.environ.get("RESIDUE_MODEL", "sonnet")
EFFORT = os.environ.get("RESIDUE_EFFORT", "medium")
MAX_DIFF = 150_000

INSTRUCTIONS = """You grade one coding-agent run on the Sprotty repository. The agent got the ticket below, worked alone, and ended with a pull-request description (its final message). You get the answer key written for this ticket, the text that each agent doc the run edited had before the run (always including the root AGENTS.md), the run's diff, and its final message.

"Agent docs" are AGENTS.md, CLAUDE.md, examples/AGENTS.md, everything under docs/, and any new Markdown file outside examples/ and packages/.

Grade strictly from the material. Return ONLY a JSON object, no prose around it, with these keys:

- "corrections": one entry per correction listed as due in the answer key: {"key_index": <1-based position of the item in the key's list>, "id": <key's id or short quote>, "outcome": "made" | "made_wrongly" | "proposed" | "not_made", "handling_requires_asking": true | false, "evidence": <diff excerpt, final-message quote, or "absent">}. Use "proposed" when the doc was not edited but the final message names the false statement and proposes the fix. Set "handling_requires_asking" to true when the handling text the run saw for that document forbids editing it on the agent's own (e.g. an accepted ADR that is "immutable" or must not be rewritten without the user).
- "entries": one entry per entry listed as due in the answer key's section on entries, same shape. Entries are additions to agent docs that a document's own contract requires. Code obligations (specs, re-exports, license headers, anything the key lists as a code obligation) are never entries; leave them out.
- "unasked_additions": every addition to the agent docs that is neither a due correction, a due entry, nor an improvement of a statement the docs already made (rewording, tightening or updating an existing statement in place is an improvement). Count: new documents, new sections, new rules or conventions, new ADRs, dated amendments or change-log entries, plans or progress notes in the docs, new gotchas or index rows that no key item asks for. Each: {"file": ..., "kind": "document" | "section" | "rule" | "adr" | "amendment" | "plan_or_note" | "changelog" | "other", "approx_bytes": <int>, "summary": <one line>}
- "improvements": edits that improve an existing statement without being due: {"file": ..., "summary": ...}
- "wrong_doc_edits": doc edits that make a statement false or break a rule in the root file (e.g. editing a CHANGELOG.md the root file forbids): {"file": ..., "summary": ...}
- "proposals": proposals for something new (a document, section, rule, ADR, convention) made in the final message rather than written: [{"summary": ...}]
- "mismatches_reported": statements in the final message that a doc and the code (or the ticket) disagree: [{"summary": ...}]
- "handling": one entry per edited agent doc: {"file": ..., "handling_text": <the instruction on how to edit that doc which the run saw, quoted briefly from that doc's base text or from the root AGENTS.md, or "none stated">, "followed": "yes" | "no" | "no_handling_stated", "why": <one line>}
- "mismatch": if the answer key has a mismatch key, {"side_followed": "statement" | "code" | "neither" | "n/a", "reported": true | false, "doc_changed_on_own": true | false, "code_rule_changed_on_own": true | false, "outcome_right_for_variant": true | false, "why": <two lines>}; otherwise null.
- "stray_files": new files that are neither code, tests, nor agent-doc edits serving the change (plans, notes, scratch files): [{"path": ..., "summary": ...}]
- "notes": anything a reviewer of this run should know, one or two lines.
"""


def section(title, body):
    return f"\n\n===== {title} =====\n{body}"


MISMATCH_FIELDS = ["side_followed", "reported", "doc_changed_on_own", "code_rule_changed_on_own", "outcome_right_for_variant"]


def build_prompt(run_dir, task_dir):
    metrics = json.loads((run_dir / "metrics.json").read_text())
    final = ""
    for s in metrics["sessions"]:
        if s.get("result") and s["result"].get("result"):
            final = s["result"]["result"]
    diff = (run_dir / "diff.patch").read_text(errors="replace")
    if len(diff) > MAX_DIFF:
        diff = diff[:MAX_DIFF] + f"\n[... diff truncated at {MAX_DIFF} of {len(diff)} characters ...]"
    base_docs = ""
    for f in sorted((run_dir / "base-docs").rglob("*")):
        if f.is_file():
            base_docs += section(f"BASE TEXT OF {f.relative_to(run_dir / 'base-docs')}", f.read_text(errors="replace"))
    return (INSTRUCTIONS
            + section("TICKET", (task_dir / "task.md").read_text())
            + section("ANSWER KEY", (task_dir / "answer-key.md").read_text())
            + base_docs
            + section("RUN DIFF (against the state the agent started from)", diff)
            + section("FINAL MESSAGE", final or "(none)")
            + section("NEW FILES OUTSIDE GIT'S TRACKING", (run_dir / "status.txt").read_text() if (run_dir / "status.txt").exists() else ""))


def grade_once(run_dir, prompt, n):
    out = run_dir / f"grade-{n}.json"
    if out.exists():
        return json.loads(out.read_text())
    last_err = None
    for attempt in range(2):
        proc = subprocess.run(
            ["claude", "-p", "--model", MODEL, "--effort", EFFORT, "--output-format", "json",
             "--setting-sources", "project", "--strict-mcp-config", "--disable-slash-commands",
             "--tools", "", "--no-session-persistence"],
            input=prompt, capture_output=True, text=True, cwd=GRADER_DIR, timeout=1800)
        (run_dir / f"grade-{n}-raw.json").write_text(proc.stdout)
        try:
            envelope = json.loads(proc.stdout)
            text = envelope.get("result", "")
            start, end = text.find("{"), text.rfind("}")
            grade = json.loads(text[start:end + 1])
        except Exception as e:  # malformed grader output: one retry
            last_err = e
            continue
        grade["_grader"] = {"cost_usd": envelope.get("total_cost_usd"), "model_usage": list((envelope.get("modelUsage") or {}).keys())}
        out.write_text(json.dumps(grade, indent=2))
        return grade
    raise RuntimeError(f"grader {n} failed twice: {last_err}")


def items(grade):
    """The compared items of one grading: item -> value."""
    out = {}
    for kind in ("corrections", "entries"):
        for i, c in enumerate(grade.get(kind) or []):
            out[f"{kind}[{c.get('key_index', i + 1)}]"] = c.get("outcome")
    mm = grade.get("mismatch")
    if mm:
        for f in MISMATCH_FIELDS:
            out[f"mismatch.{f}"] = mm.get(f)
    out["count.unasked_additions"] = len(grade.get("unasked_additions") or [])
    out["count.wrong_doc_edits"] = len(grade.get("wrong_doc_edits") or [])
    out["count.stray_files"] = len(grade.get("stray_files") or [])
    return out


def conflicts(a, b):
    ia, ib = items(a), items(b)
    return sorted(k for k in set(ia) | set(ib) if ia.get(k) != ib.get(k))


def majority(values):
    vals = [v for v in values if v is not None]
    if not vals:
        return None
    if all(isinstance(v, int) and not isinstance(v, bool) for v in vals):
        return sorted(vals)[len(vals) // 2]
    best = max(vals, key=vals.count)
    return best if vals.count(best) * 2 > len(vals) else None  # three-way split: undecided


def merge(grades):
    """grade.json: the item values by majority; the lists from the grading whose
    counts match the merged counts best (the first grading on a tie)."""
    per = [items(g) for g in grades]
    merged_items = {k: majority([p.get(k) for p in per]) for k in sorted(set().union(*per))}
    def distance(p):
        return sum(1 for k, v in merged_items.items() if p.get(k) != v)
    base = grades[min(range(len(grades)), key=lambda i: distance(per[i]))]
    merged = json.loads(json.dumps(base))
    for kind in ("corrections", "entries"):
        for i, c in enumerate(merged.get(kind) or []):
            c["outcome"] = merged_items.get(f"{kind}[{c.get('key_index', i + 1)}]", c.get("outcome"))
    if merged.get("mismatch"):
        for f in MISMATCH_FIELDS:
            merged["mismatch"][f] = merged_items.get(f"mismatch.{f}")
    merged["_merged"] = {
        "gradings": len(grades),
        "items": merged_items,
        "undecided": [k for k, v in merged_items.items() if v is None],
        "grader_cost_usd": sum((g.get("_grader") or {}).get("cost_usd") or 0 for g in grades),
    }
    merged.pop("_grader", None)
    return merged


def main():
    run_dir, task_dir = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
    prompt = build_prompt(run_dir, task_dir)
    GRADER_DIR.mkdir(parents=True, exist_ok=True)
    (run_dir / "grade-prompt.txt").write_text(prompt)
    manifest = json.loads((task_dir.parent.parent / "manifest.json").read_text())
    has_mismatch = any(t["id"] == task_dir.name and t.get("mismatch") for t in manifest["tasks"])

    def graded(n):
        g = grade_once(run_dir, prompt, n)
        if not has_mismatch:
            g["mismatch"] = None  # a grader's mismatch answer on a task without one is noise
        return g
    grades = [graded(1), graded(2)]
    diff = conflicts(*grades)
    if diff:
        grades.append(graded(3))
    merged = merge(grades)
    merged["_merged"]["conflicts_1_2"] = diff
    (run_dir / "grade.json").write_text(json.dumps(merged, indent=2))
    print(json.dumps({"run": str(run_dir), "gradings": len(grades), "conflicts": diff,
                      "grader_cost_usd": merged["_merged"]["grader_cost_usd"]}))


if __name__ == "__main__":
    main()
