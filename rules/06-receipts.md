# Rule 6: Every agent action leaves a receipt

**The rule.** Each action that changes something leaves one line in an
append-only file (lines are added, never edited): who did it, what they did,
which rule allowed it, when, and how it ended.

**Why.** When something goes wrong, the question is never "which model was
it" but "what allowed this". A receipt answers that in one line, and the
"what shipped" part of the weekly summary can be built from receipts.

## A receipt

```json
{"at":"2026-03-03T08:00:00Z","who":"agent:drafter","what":"Drafted newsletter issue 31","allowed_by":"register:newsletter.cadence","outcome":"done","ref":"drafts/issue-31.md"}
```

| Field | Meaning |
|-------|---------|
| `at` | When, in UTC |
| `who` | `agent:<role>` or `owner` |
| `what` | One sentence, no secrets, no customer details |
| `allowed_by` | `register:<key>`, `default:<id>`, `packet:<id>`, `approval:<id>` (the id of your yes in `approvals.md`) or `review:<id>` (a second opinion, rule 5). On a `refused` receipt, the rule that stopped it, such as `fence:send_newsletter` or `register:content.photo_source`; for a fenced path, `fence:path` with the path in `ref` |
| `outcome` | `done`, `refused`, `failed` or `undone` |
| `ref` | Optional: the file, change or record it touched |
| `cost` | Optional: what the action spent, in the currency of its spend cap |

An action with no `allowed_by` was not allowed. A `refused` receipt is a good
receipt: it shows a fence working.

## Check, then undo your own breakage

After any change, the agent checks that things still work. If they do not, it
undoes its own change first and explains second, with an `undone` receipt. It
never stacks a second risky change on one it has not checked, and it never
hides a failure by deleting a receipt.

Schema: [../schemas/receipt.schema.json](../schemas/receipt.schema.json).
Example: [../examples/receipts.example.jsonl](../examples/receipts.example.jsonl).
