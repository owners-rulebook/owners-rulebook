# The Owner's Rulebook kit

Own the rules. Rent the robots.

This kit is a small set of plain files for a one-person business that lets AI
agents do real work. The agents can change. The rules stay yours. Nothing here
is software you have to run: every file is Markdown or JSON, and any agent that
reads files can follow it.

The kit holds seven rules, four blank templates, the file formats (schemas)
and one worked example. The example business is made up: Mira runs a
one-person pottery studio with a newsletter, and lets agents draft, file and
tidy for her. Swap her details for yours.

## The seven rules

| # | Rule | File |
|---|------|------|
| 1 | Write each decision down once | [rules/01-decision-register.md](rules/01-decision-register.md) |
| 2 | Small, safe choices go ahead unless you say no | [rules/02-standing-defaults.md](rules/02-standing-defaults.md) |
| 3 | A real choice arrives as one question with a recommended answer | [rules/03-decision-packets.md](rules/03-decision-packets.md) |
| 4 | Count what needs you, and keep the count falling | [rules/04-needs-you-budget.md](rules/04-needs-you-budget.md) |
| 5 | Fence what only you may change | [rules/05-fences.md](rules/05-fences.md) |
| 6 | Every agent action leaves a receipt | [rules/06-receipts.md](rules/06-receipts.md) |
| 7 | Say what you expect before you try something | [rules/07-experiment-ledger.md](rules/07-experiment-ledger.md) |

Most of what an agent does is decided by these files, not by the model. That
is why you can swap one model for another without rewriting anything.

## Start in an hour

1. Copy everything in this folder except `checks/` into the root of your
   project. Most coding
   agents read [AGENTS.md](AGENTS.md) by name; for others, point them at it in
   their first message.
2. Copy [examples/register.example.json](examples/register.example.json) to
   `register.json`. Replace Mira's decisions with three questions you are
   tired of answering. Keep `owner.urgent_channel` and
   `reporting.weekly_summary`, with your own values.
3. Copy [examples/fences.example.json](examples/fences.example.json) to
   `fences.json` and list your own fences.
4. Copy [examples/standing-defaults.example.json](examples/standing-defaults.example.json)
   to `standing-defaults.json` with an empty `defaults` list, and create an
   empty `receipts.jsonl`, an empty `approvals.md`, and a `never-public.md`
   listing words and details that must never go out, one per line. Make
   folders for `packets/`, `reviews/`, `experiments/` and `summaries/`.
5. At the end of the week, fill [templates/weekly-summary.md](templates/weekly-summary.md),
   or have an agent fill it from the receipts.

That is the whole setup. Add the other rules when a week shows you need them.

## Check that the rules carry over

[checks/rules-test.md](checks/rules-test.md) is a short scripted test: ten
tasks, run by agents from two different vendors, three times each. If the
rules are written well, both vendors make the same calls. Run it on your own
files when you change a rule or change vendor, and keep your own results
table.

## The operator's log

[templates/operator-log.md](templates/operator-log.md) is a weekly log you can
publish or keep private: how many things needed you, optionally how much of
your time the system took, what shipped, one thing that broke and one lesson.

## Words used

- **Agent**: an AI tool that reads files and does tasks for you.
- **Append-only**: lines are added at the end and never edited.
- **Glob pattern**: a file pattern; `legal/**` means everything in `legal/`.
- **Schema**: a file that says which fields a JSON file must have. Most
  checkers do not test date formats unless you switch that on.
- **UTC**: world time with no time zone, so receipts sort correctly.

## What this kit is not

- Not a product and not a service. There is no support. Issues and ideas are
  welcome; answers are not promised.
- Not advice for your situation. The rules describe one way of working.
- Not a framework to install. If a file does not help you, delete it.

## Files

- `AGENTS.md`: the instructions agents read first
- `rules/`: one page per rule
- `templates/`: blank forms to copy
- `schemas/`: the formats of the register, defaults, fences and receipts
- `examples/`: Mira's filled-in files
- `checks/`: the rules test
- `LICENSE.md`: the licence
- `kit.manifest.json`: the list of files that belong to the kit
