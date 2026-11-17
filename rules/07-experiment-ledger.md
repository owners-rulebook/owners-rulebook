# Rule 7: Say what you expect before you try something

**The rule.** Before an agent (or you) tries anything whose result is
uncertain (a new channel, a new format, a change to how something works),
write down what you expect to happen, how you will measure it, and what
result would prove you wrong. Close the entry with what actually happened.

**Why.** Without a prediction, every result looks like a lesson and nothing
is ever stopped. With one, a dead idea stays dead until new evidence arrives,
and you learn how often your guesses hold.

## An entry

Save each one as `experiments/<id>.md`.

| Field | Meaning |
|-------|---------|
| `id` | A short name |
| `prediction` | What you expect, with the number you will check |
| `metric` | Where the number comes from |
| `falsifier` | The result that means "stop" (what would prove you wrong) |
| `check_on` | The date you will look at the number |
| `opened_at` / `closed_at` | Dates |
| `status` | `running`, `passed`, `killed` or `blocked` (cannot be measured yet; say why) |
| `prediction_held` | `true` or `false` once closed |
| `verdict_reason` | One sentence on why |

## Two habits that make it work

- A killed experiment can only be reopened with evidence it did not have.
- The weekly summary lists what closed and how often predictions held. That
  rate tells you where your judgement is off.

Template: [../templates/experiment.md](../templates/experiment.md).
