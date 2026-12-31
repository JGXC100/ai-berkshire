# AI Berkshire

Value investment research workflows, deterministic audit tools, evaluation harnesses, and published research reports grounded in Buffett, Munger, Duan Yongping, and Li Lu frameworks.

## Language

### Report publishing

**Report Catalog**:
The single Git-backed registry of tracked Markdown research documents, their **Report Bucket**, canonical company alias, publication date, and **Draft** classification.
_Avoid_: Site index, file list

**Report Bucket**:
The top-level taxonomy grouping a tracked document as a company report, theme study, master study, screen pool, WeChat publication, live-portfolio note, or other.
_Avoid_: Category, folder type

**Draft**:
An intermediate working artifact (evidence ledger, audit notes, raw data collection, verification sheet, or draft workpaper) retained in Git for traceability but excluded from reader-facing published listings unless explicitly promoted.
_Avoid_: Scratch file, temp report

**Canonical Alias**:
The single authoritative mapping from legacy directory names or alternate company names to a company's display name.
_Avoid_: Folder map, rename dict

### Evaluation

**Judge Panel**:
One or more model identities assigned to score a report or ballot under a frozen rubric configuration; formal evidence requires family independence from the generating model.
_Avoid_: Reviewer group, grader list

**Ballot**:
A judge's structured rubric scoring record containing per-item grades or pass/fail verdicts, reasons, and verbatim text quotes verified against the submitted document.
_Avoid_: Vote JSON, review dump

**Quote Threshold**:
The minimum rubric score at which a depth item requires a verified verbatim excerpt from the report body.
_Avoid_: Score bar, citation cutoff

**Forecast Suite**:
A frozen set of anonymized historical company-window cases (`pilot12`, `panel50`, or `multi`) whose input packets are strictly separated from target outcomes until judging completes.
_Avoid_: Backtest batch, sample pack

**Daily Tier / Full Tier**:
The two replay budgets over a **Forecast Suite**: a deterministic six-firm development rotation (one essay-judged case per round) for debugging, versus all fifty firms essay-judged for formal comparison.
_Avoid_: Fast mode, slow mode
