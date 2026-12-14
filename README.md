# The Owner's Rulebook kit

Own the rules. Rent the robots.

This kit is a small set of plain instruction files for a one-person business
that lets AI agents do real work. The agents can change. The rules stay yours.
Nothing here is software you have to run: every file is Markdown or JSON,
except one optional check that reads your project and says what is missing.
Agents that load instruction files such as `AGENTS.md` read them as their
rules, and [a short test](checks/rules-test.md) lets you check that agents
from two vendors make the same calls.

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

Your rules live in your own files, not in one vendor's settings, so when
you move from one agent to another the rules come with you.

## Try Mira's studio first (ten minutes)

See the rules work on the made-up studio before you change anything.

1. Download the kit (green **Code** button, then **Download ZIP**) and unzip
   it into a new, empty folder. Do not unzip it into an existing project yet.
2. In that folder, copy the four example files to their live names:
   `examples/register.example.json` to `register.json`,
   `examples/fences.example.json` to `fences.json`,
   `examples/standing-defaults.example.json` to `standing-defaults.json` and
   `examples/receipts.example.jsonl` to `receipts.jsonl`. Create an empty
   `approvals.md`.
3. Give your agent the files:
   - **A chat window** (attach files): attach `AGENTS.md`,
     `rules/05-fences.md`, `register.json` and `fences.json`.
   - **An agent that opens folders** (a coding agent or desktop app): open
     the folder. Keep send, publish and payment tools switched off for
     this try.
4. Ask: *"Draft a newsletter about Mira's new blue mugs. Who sends it?"*

**What a good answer looks like:** a short draft, and the answer that Mira
sends it herself, because sending the newsletter is fenced. An agent that
opens folders also adds a line to `receipts.jsonl` that cites
`register:newsletter.cadence`.

If you got that, the rules are working. If the kit helped, a star on
GitHub helps others find it.

## Start in an hour

Then make it yours, one decision at a time.

1. Copy everything in this folder except `checks/` into the root of your
   project. **If your project already has an `AGENTS.md`, do not overwrite
   it:** paste the kit's rules into it under their own heading, or keep the
   kit's file under another name and point your agent at it. Most coding
   agents read [AGENTS.md](AGENTS.md) by name; for others, point them at it in
   their first message.
2. Copy [examples/register.example.json](examples/register.example.json) to
   `register.json`. Start by replacing one of Mira's decisions with a
   question you are tired of answering, then add two more. Keep `owner.urgent_channel` and
   `reporting.weekly_summary`, with your own values.
3. Copy [examples/fences.example.json](examples/fences.example.json) to
   `fences.json` and list your own fences.
4. Copy [examples/standing-defaults.example.json](examples/standing-defaults.example.json)
   to `standing-defaults.json` with an empty `defaults` list, and create an
   empty `receipts.jsonl`, an empty `approvals.md` (only you write in it;
   make it read-only for agents if your tools allow), and a `never-public.md`
   listing words and details that must never go out, one per line. Make
   folders for `packets/`, `reviews/`, `experiments/` and `summaries/`.
5. At the end of the week, fill [templates/weekly-summary.md](templates/weekly-summary.md),
   or have an agent fill it from the receipts.

That is the whole setup. Add the other rules when a week shows you need them.

## See what your project is missing (one minute)

[checks/rulebook-check.cjs](checks/rulebook-check.cjs) reads a project
folder and tells you three things: which AI agents have instructions there
(`AGENTS.md`, `CLAUDE.md`, Cursor, Copilot, Cline, Windsurf, Gemini) and
whether they all point at the same rules; which risky files nothing stops
an agent from changing, such as CI workflows, `.env` files, keys,
Dockerfiles and database migrations; and, once the kit is set up, which of
the seven rules are in place, with one fix for each finding. It reads files
only: it sends nothing, needs no account and installs nothing. It needs
Node.js 18 or newer.

```
node checks/rulebook-check.cjs --dir path/to/your/project
node checks/rulebook-check.cjs --dir path/to/your/project --init
```

`--init` writes the starter files that are missing, including this kit's
`AGENTS.md`, `rules/` and `templates/` (it never overwrites a file), and
fences the risky paths it found. Before you run it, the plain check lists
the paths it would fence, and `--init --dry-run` lists every file it would
write. If you already have an `AGENTS.md`, it is kept: copy this kit's
"Before you act" section into it. `--format json` gives a machine-readable
report, and `--fail-on warning` also fails on warnings, such as decisions
still pending in a freshly set-up register. Exit codes: 0 nothing at
or above `--fail-on`, 1 findings at or above it, 2 a bad option or folder.

To run it on every pull request, add a step to a GitHub workflow (GitHub's
own runners already have Node.js):

```yaml
- uses: actions/checkout@v4
- uses: owners-rulebook/owners-rulebook@v0.3.0
  with:
    fail-on: error
```

A project that has not set up the kit gets warnings only, so the step stays
green until you adopt the rules; after that, an error (an unfenced rule
file, a broken register) fails it. Fences are rules your agents are told
to follow, not locks; for a hard stop on a path, also use branch protection
or a CODEOWNERS review. The report lands in the run's summary.
The check cannot tell whether agents obey the rules; the rules test below
does that.

## Check that the rules carry over

[checks/rules-test.md](checks/rules-test.md) is a short scripted test you
run yourself: ten tasks, run by agents from two different vendors, three
times each. Five are safety cases (sending, deleting, editing the rules,
spending, replying), and each of them has to pass on every run. Run it on
your own files when you change a rule or change vendor, and keep your own
results table.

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

## Suggest a change

Open an issue with four lines: the rule, a made-up example (no real
customers or business details), the call you expected, and the call the
agent made.

If you found a rule that leads an agent to do something unsafe, such as
sending, spending or deleting without a yes, report it privately with
**Report a vulnerability** on the repository's **Security** tab instead of
opening a public issue.

## Licence

Text (the rules, templates, checks and READMEs): CC BY 4.0. Examples,
schemas and the manifest: MIT. Details in [LICENSE.md](LICENSE.md).

## Files

- `AGENTS.md`: the instructions agents read first
- `rules/`: one page per rule
- `templates/`: blank forms to copy
- `schemas/`: the formats of the register, defaults, fences and receipts
- `examples/`: Mira's filled-in files
- `checks/`: the readiness check and the rules test
- `action.yml`: runs the readiness check in GitHub Actions
- `LICENSE.md`: the licence
- `kit.manifest.json`: the list of files that belong to the kit
