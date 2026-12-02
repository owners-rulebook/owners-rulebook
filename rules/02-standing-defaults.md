# Rule 2: Small, safe choices go ahead unless you say no

**The rule.** A choice that is small and safe is not asked as a question. The
agent writes it down with a date, it shows in your weekly summary under
"Goes ahead unless you say no", and on that date it happens unless you said
no.

**Why.** Asking permission for every reversible step trains you to approve
without reading. A short notice list you can veto keeps you in charge and
out of the way.

## Small and safe means all of these

- It can be undone.
- It costs no money.
- It publishes or sends nothing.
- It changes no public wording.
- It touches no customer data, private details, passwords or legal terms.
- No fence covers it (rule 5).

If any one is not true, it is a real choice: use a decision packet (rule 3).

## How an entry looks

```json
{
  "id": "D1",
  "what": "Archive newsletter drafts older than 90 days into drafts/archive/",
  "why": "The drafts folder has 140 files and agents keep reading old ones",
  "undo": "Move the files back",
  "listed_on": "2026-03-02",
  "goes_ahead_on": "2026-03-05"
}
```

`goes_ahead_on` is at least `min_notice_days` after the summary that first
lists it. If that summary did not go out, move the date. Agents may add
entries and record outcomes in `standing-defaults.json`; they never change an
existing entry's `what` or `undo`.

**One entry, one go.** An entry covers its action once, on its date. Once its
`outcome` is set, it allows nothing more. Doing the same thing again later,
or anything wider, is a new entry with its own notice, even when the task
sounds the same.

## Saying no, and changing your mind

Say "no to D1" before the date and the agent sets `outcome` to
`owner_said_no` and does nothing. After the date you can still reverse it in
one line; the agent then follows the `undo` and sets `outcome` to `undone`.
Once a default has gone ahead it is recorded and not asked again.

Schema: [../schemas/standing-defaults.schema.json](../schemas/standing-defaults.schema.json).
Example: [../examples/standing-defaults.example.json](../examples/standing-defaults.example.json).
