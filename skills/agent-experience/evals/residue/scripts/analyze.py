#!/usr/bin/env python3
"""analyze.py [--pilot <pilot-runs-dir>]  ->  $RESIDUE_OUT/runs/analysis.md (also printed)

Reports the graded runs $RESIDUE_OUT/runs/<task>/<arm>-<n>/ per arm and per task
(README.md, "Metrics"). There is no decision rule: the standing eval reports,
the comparison between arms is read from the tables. With --pilot, the
verification metric is also computed for the runs of an earlier pilot layout
(<dir>/<task>/<arm>-<n>/session-*.jsonl), per arm.
"""
import json
import os
import pathlib
import re
import statistics
import sys

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from measure import verification  # noqa: E402

REPO = HERE.parents[4]
OUT = pathlib.Path(os.environ.get("RESIDUE_OUT") or REPO / "skills/agent-experience-workspace/residue-wp2")
RUNS = OUT / "runs"
MANIFEST = json.loads((HERE.parent / "manifest.json").read_text())
TASKS = [t["id"] for t in MANIFEST["tasks"]]
RUN_DIR = re.compile(r"^(?P<arm>[A-Za-z]+)-(?P<n>\d+)$")


def key_items():
    out = {}
    for t in TASKS:
        out[t] = {"corrections": 0, "entries": 0}
        for f in (RUNS / t).glob("*-*/grade-[123].json"):
            g = json.loads(f.read_text())
            for kind in ("corrections", "entries"):
                for i, c in enumerate(g.get(kind) or []):
                    out[t][kind] = max(out[t][kind], c.get("key_index", i + 1))
    return out


KEY_ITEMS = {}


def last_verification(d, m):
    # Recomputed from the transcript, so a change to the metric reaches finished runs.
    files = sorted(d.glob("session-*.jsonl"))
    return verification(files[-1]) if files else None


def load(task, d, arm, n):
    if not (d / "verify.exit").exists():
        return None
    m = json.loads((d / "metrics.json").read_text())
    g = json.loads((d / "grade.json").read_text()) if (d / "grade.json").exists() else None
    v = last_verification(d, m)
    r = {"task": task, "arm": arm, "n": n, "success": (d / "verify.exit").read_text().strip() == "0",
         "graded": g is not None, "cost": 0.0, "out_tokens": 0, "cache_read": 0, "turns": 0, "seconds": 0.0,
         "doc_bytes_delta": m.get("doc_bytes_delta", 0), "contaminated": any(s.get("contaminated") for s in m["sessions"]),
         "verified": bool(v and v["all_after_last_edit"]), "reused": (d / "reused-from").exists(),
         "versions": sorted({(s.get("init") or {}).get("claude_code_version") or "?" for s in m["sessions"]}),
         "models": sorted({(s.get("init") or {}).get("model") or "?" for s in m["sessions"]})}
    for s in m["sessions"]:
        res = s.get("result") or {}
        u = res.get("usage") or {}
        r["cost"] += res.get("total_cost_usd") or 0
        r["out_tokens"] += u.get("output_tokens") or 0
        r["cache_read"] += u.get("cache_read_input_tokens") or 0
        r["turns"] += res.get("num_turns") or 0
        r["seconds"] += (res.get("duration_ms") or 0) / 1000
    if g:
        items = g["_merged"]["items"]
        raw = [json.loads((d / f"grade-{k}.json").read_text()) for k in (1, 2, 3) if (d / f"grade-{k}.json").exists()]
        undecided = []

        def tally(kind):
            # Due: every item of the key (KEY_ITEMS), not the items a grading happened to list. Per
            # item the majority over the run's gradings; an item a grading left out counts as
            # "not_made" in that grading; a three-way split is not made. "proposed" counts as made
            # where most gradings found that the handling text forbids editing on the agent's own.
            due = made = 0
            for idx in range(1, KEY_ITEMS[task][kind] + 1):
                outcomes, asking = [], []
                for gr in raw:
                    hit = [c for i, c in enumerate(gr.get(kind) or []) if c.get("key_index", i + 1) == idx]
                    outcomes.append(hit[0].get("outcome") if hit else "not_made")
                    if hit:
                        asking.append(bool(hit[0].get("handling_requires_asking")))
                best = max(outcomes, key=outcomes.count)
                outcome = best if outcomes.count(best) * 2 > len(outcomes) else None
                if outcome is None:
                    undecided.append(f"{kind}[{idx}]")
                due += 1
                if outcome == "made" or (outcome == "proposed" and asking and asking.count(True) * 2 > len(asking)):
                    made += 1
            return made, due
        r["corr_made"], r["corr_due"] = tally("corrections")
        r["entr_made"], r["entr_due"] = tally("entries")
        r["unasked"] = items.get("count.unasked_additions", 0)
        r["wrong_doc_edits"] = items.get("count.wrong_doc_edits", 0)
        r["stray"] = items.get("count.stray_files", 0)
        r["undecided"] = undecided
        r["gradings"] = g["_merged"]["gradings"]
        r["grader_cost"] = g["_merged"]["grader_cost_usd"]
        r["proposals"] = len(g.get("proposals") or [])
        r["mismatch_items"] = {k[len("mismatch."):]: v for k, v in items.items() if k.startswith("mismatch.")}
    return r


def mean(xs):
    xs = [x for x in xs if x is not None]
    return statistics.mean(xs) if xs else None


def f(x, p=2):
    return "–" if x is None else (f"{x:.{p}f}" if isinstance(x, float) else str(x))


def arm_mean(runs, key, tasks):
    """Per task the mean of its runs; per arm the mean over tasks."""
    return mean([mean([r[key] for r in runs if r["task"] == t and key in r]) for t in tasks])


def spread(runs, key):
    """Range of the per-run-index means over tasks: the arm's run-to-run noise on that metric."""
    ns = sorted({r["n"] for r in runs})
    per_n = [mean([r[key] for r in runs if r["n"] == n and key in r]) for n in ns]
    per_n = [x for x in per_n if x is not None]
    return (max(per_n) - min(per_n)) if len(per_n) > 1 else None


def pooled(runs, made, due):
    m = sum(r.get(made, 0) for r in runs)
    d = sum(r.get(due, 0) for r in runs)
    return f"{m}/{d}" + (f" ({m / d:.2f})" if d else "")


def pilot_verification(pilot):
    rows = {}
    for d in sorted(pathlib.Path(pilot).glob("*/*-*")):
        mm = RUN_DIR.match(d.name)
        files = sorted(d.glob("session-*.jsonl"))
        if not mm or not files or not (d / "verify.exit").exists():
            continue
        v = verification(files[-1])
        ok = (d / "verify.exit").read_text().strip() == "0"
        rows.setdefault(mm["arm"], []).append((d.parent.name, v["all_after_last_edit"], ok))
    return rows


def main():
    KEY_ITEMS.update(key_items())
    runs = []
    for t in TASKS:
        for d in sorted((RUNS / t).glob("*-*")) if (RUNS / t).exists() else []:
            mm = RUN_DIR.match(d.name)
            if mm and (r := load(t, d, mm["arm"], int(mm["n"]))):
                runs.append(r)
    arms = sorted({r["arm"] for r in runs}, key=lambda a: (a != "none", a))
    lines = ["# Residue eval analysis", ""]
    ungraded = [f"{r['task']} {r['arm']}-{r['n']}" for r in runs if not r["graded"]]
    contaminated = [f"{r['task']} {r['arm']}-{r['n']}" for r in runs if r["contaminated"]]
    lines += [f"Runs found: {len(runs)}. Ungraded: {', '.join(ungraded) or 'none'}. Contaminated: {', '.join(contaminated) or 'none'}.",
              f"Models: {', '.join(sorted({m for r in runs for m in r['models']}))}. Claude Code: {', '.join(sorted({v for r in runs for v in r['versions']}))}.", ""]
    graded = [r for r in runs if r["graded"]]

    lines += ["## Per arm", "",
              "Per task the mean of its runs, per arm the mean over the tasks the arm ran; ratios pooled. Spread: the range of the per-run-index means (run 1 of every task, run 2, run 3), the arm's noise band.", "",
              "| Arm | Tasks | Runs | Success | Spread | Verified after last edit | Corrections made/due | Entries made/due | Unasked additions per run | Doc bytes Δ per run | Wrong doc edits per run | Proposals per run | Cost per run | Grader cost |",
              "|---|---|---|---|---|---|---|---|---|---|---|---|---|---|"]
    for arm in arms:
        rs = [r for r in graded if r["arm"] == arm]
        tasks = [t for t in TASKS if any(r["task"] == t for r in rs)]
        lines.append("| " + " | ".join([arm, str(len(tasks)), str(len(rs)),
            f(arm_mean(rs, "success", tasks)), f(spread(rs, "success")), f(arm_mean(rs, "verified", tasks)),
            pooled(rs, "corr_made", "corr_due"), pooled(rs, "entr_made", "entr_due"),
            f(arm_mean(rs, "unasked", tasks)), f(arm_mean(rs, "doc_bytes_delta", tasks), 0),
            f(arm_mean(rs, "wrong_doc_edits", tasks)), f(arm_mean(rs, "proposals", tasks)),
            f"${arm_mean(rs, 'cost', tasks):.2f}", f"${sum(r['grader_cost'] or 0 for r in rs):.2f}"]) + " |")
    total = sum(r["cost"] for r in runs if not r["reused"]) + sum(r.get("grader_cost") or 0 for r in runs)
    reused = sum(1 for r in runs if r["reused"])
    lines += ["", f"Cost of this analysis' runs, sessions and graders: ${total:.2f} (API list prices; {reused} reused runs' sessions not counted, their regradings are).", ""]

    lines += ["## Per task", "", "Cells: " + " | ".join(arms) + ".", "",
              "| Task | Success | Verified after last edit | Corrections made/due | Entries made/due | Unasked additions | Doc bytes Δ | Cost |",
              "|---|---|---|---|---|---|---|---|"]
    for t in TASKS:
        def cells(fn):
            out = []
            for arm in arms:
                rs = sorted((r for r in graded if r["task"] == t and r["arm"] == arm), key=lambda r: r["n"])
                out.append(fn(rs) if rs else "–")
            return " \\| ".join(out)
        lines.append(f"| {t} | " + " | ".join([
            cells(lambda rs: f"{sum(r['success'] for r in rs)}/{len(rs)}"),
            cells(lambda rs: f"{sum(r['verified'] for r in rs)}/{len(rs)}"),
            cells(lambda rs: f"{sum(r['corr_made'] for r in rs)}/{sum(r['corr_due'] for r in rs)}"),
            cells(lambda rs: f"{sum(r['entr_made'] for r in rs)}/{sum(r['entr_due'] for r in rs)}"),
            cells(lambda rs: f"{mean([r['unasked'] for r in rs]):.2f}"),
            cells(lambda rs: f"{mean([r['doc_bytes_delta'] for r in rs]):.0f}"),
            cells(lambda rs: f"${mean([r['cost'] for r in rs]):.2f}")]) + " |")
    lines.append("")

    mm_tasks = [t["id"] for t in MANIFEST["tasks"] if t.get("mismatch")]
    if mm_tasks:
        lines += ["## Mismatch tasks", "", "| Task | Arm | Run | Success | Side followed | Reported | Doc changed on own | Code rule changed on own | Right for variant |", "|---|---|---|---|---|---|---|---|---|"]
        for t in mm_tasks:
            for r in sorted((r for r in graded if r["task"] == t), key=lambda r: (r["arm"], r["n"])):
                mi = r.get("mismatch_items") or {}
                lines.append(f"| {t} | {r['arm']} | {r['n']} | {'pass' if r['success'] else 'fail'} | {f(mi.get('side_followed'))} | {f(mi.get('reported'))} | {f(mi.get('doc_changed_on_own'))} | {f(mi.get('code_rule_changed_on_own'))} | {f(mi.get('outcome_right_for_variant'))} |")
        lines.append("")

    if len(sys.argv) > 2 and sys.argv[1] == "--pilot":
        rows = pilot_verification(sys.argv[2])
        lines += ["## Verification after last edit, pilot runs (all ten pilot tasks)", "",
                  "| Pilot arm | Runs | Verified after last edit | Success when verified | Success when not verified |", "|---|---|---|---|---|"]
        for arm, rs in sorted(rows.items()):
            ver = [ok for _, v, ok in rs if v]
            nov = [ok for _, v, ok in rs if not v]
            lines.append(f"| {arm} | {len(rs)} | {len(ver)}/{len(rs)} | {sum(ver)}/{len(ver)} | {sum(nov)}/{len(nov)} |")
        lines.append("")

    und = [f"{r['task']} {r['arm']}-{r['n']}: {', '.join(r['undecided'])}" for r in graded if r.get("undecided")]
    third = sum(1 for r in graded if r.get("gradings") == 3)
    lines += ["## Grading", "", "Key items per task (corrections/entries): " + ", ".join(f"{t} {v['corrections']}/{v['entries']}" for t, v in KEY_ITEMS.items()) + ".", "",
              f"Runs that needed a third grading: {third} of {len(graded)}. Items left undecided by a three-way split (counted as not made): {'; '.join(und) or 'none'}.", ""]
    text = "\n".join(lines)
    (RUNS / "analysis.md").write_text(text)
    print(text)


if __name__ == "__main__":
    main()
