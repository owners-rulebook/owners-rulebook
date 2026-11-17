# Rule 1: Write each decision down once

**The rule.** Every decision you make about how the business runs goes into
one file, the register. An agent that meets the same question again reads the
answer instead of asking you.

**Why.** Many of an owner's interruptions are the same few questions asked by
different agents on different days. Answering once and writing it down is a
cheap way to save attention.

## What an entry holds

| Field | Meaning |
|-------|---------|
| `key` | A short dotted name, such as `newsletter.cadence` |
| `status` | `approved`, `pending` or `superseded` |
| `value` | The decision itself, as data an agent can read |
| `rule` | One or two sentences in plain words |
| `do_not_reask` | `true` when agents must not raise it again |
| `review_condition` | When it may be reopened: a date, a condition in words (such as `subscribers_over_500`), or `owner_revision` |
| `decided_at` | When you decided (for a `pending` entry: when it was raised) |
| `source` | Optional: your own words and the date, so nobody argues later about what was decided |
| `supersedes` | Keys this entry replaces |

Schema: [../schemas/register.schema.json](../schemas/register.schema.json).
Example: [../examples/register.example.json](../examples/register.example.json).

## How agents use it

- Look up the key before asking anything.
- Use only `approved` entries. A `pending` entry means "not decided yet":
  file a decision packet (rule 3) rather than guessing.
- A newer decision wins. Give it a new key (such as
  `newsletter.cadence_2`), list the old key in its
  `supersedes`, and set the old entry's `status` to `superseded`. Do not
  delete the old entry.

## When a decision may be reopened

Only for one of these reasons, and the agent says which one and shows the
evidence:

- its `review_condition` is met;
- you revise it yourself;
- verified evidence contradicts it;
- a law, a provider's terms or a price it rests on has changed.

A new agent asking is not a reason.

## Common mistakes

- Writing the reasoning but not the rule. Agents need the rule.
- One giant entry. Split it until each key answers one question.
- Putting private details in the register. Write the rule ("ask Mira before
  quoting a price"), not the bank balance behind it.
