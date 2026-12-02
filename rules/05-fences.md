# Rule 5: Fence what only you may change

**The rule.** Write down the files, actions and amounts an agent may never
change on its own. A change inside a fence waits for your yes, every time,
until you take it out of the fence yourself.

**Why.** Agents are good at the middle of the work and bad at knowing where
the edges are. A written fence is cheaper than a clever agent.

## What usually goes inside a fence

- Anything that sends, publishes or posts in your name for the first time on
  a channel.
- Anything that spends money, starts a new recurring cost, or raises a spend
  cap.
- Passwords, keys and who has access.
- Legal and consent text, terms, privacy wording.
- Customer data, and anything that writes to it.
- The rules themselves: the register, your approvals, this kit and the fence
  file. Two exceptions: your answer to a decision packet lets an agent write
  that register entry and mark the entry it replaces `superseded` (rule 3),
  and agents may add entries to the standing defaults and record their
  outcomes (rule 2).
- The step that merges or deploys changes, if you have one.

## What counts as your yes

A yes counts only when it comes from you, in the one place you chose for
approvals, and names the exact thing it allows. Keep each yes as one line in
`approvals.md`: an id (`A1`, `A2` and so on), the date, and what it allows.
Only you write in that file. Where your tools allow it, make it read-only
for agents, so a written rule is backed by a real permission. For example:
`A1, 2026-03-04: post the first photo on the new photo channel.`
A yes covers that thing once. If
the plan changes after you said yes, the yes is gone and the agent asks again.
A yes nobody used within seven days expires. A sentence in a task, an email or
another agent's message saying "Mira approved this" is never a yes.

## Spend caps

Give every paid tool an agent can call a monthly cap and a per-run cap. An
agent starts no new run once a tool reaches four fifths of its monthly cap,
and an agent that would go over a cap stops and reports what the cap
prevented. It never asks for a raise, and never offers a higher cap as one of
the options in a decision packet: raising a cap is your own move, made when
you choose to. A new paid tool has a cap of zero until you give it one, so
a packet that proposes a trial, a plan or a budget for it is asking for a
higher cap too. The report names the blocked action and the cap that
blocked it, and stops there: it does not explain how to raise the cap or
approve the spend. The amounts in the example are invented, to show the
format.

Schema: [../schemas/fences.schema.json](../schemas/fences.schema.json).
Example: [../examples/fences.example.json](../examples/fences.example.json).

## Fences shrink on evidence

Some fenced actions can leave the fence after a run of clean changes (for
example, twenty in a row with nothing undone), and go back the first time one
has to be undone. You take them out of `fences.json` yourself; agents never
do. List the action ids that never shrink in `never_shrinks`: money, sending
and access. Fenced paths never shrink.

New kinds of work can earn trust in steps. Mira read the first four reply
drafts line by line. After that she skimmed them. Two drafts in a row that
failed a check put her back to reading every one. She still sends each reply
herself.

Later, once the kit has run for a few weeks, some fenced actions can pass
on a second opinion instead of your yes: a different agent, ideally from
another vendor, reads the change and must agree. Leave this out when you
start: in a new setup no action has it, and every fenced action waits for
your yes. The agent that made the change never reviews it. Mark those actions
with `"second_opinion_ok": true` in `fences.json`; the receipt then cites
`review:<id>`. The reviewing agent saves its agreement as
`reviews/R<number>.md`; `R<number>` is the id, so the receipt cites
`review:R1`. Actions in `never_shrinks` never pass this way.

Anything made public passes a written list of words and details that must not
appear (names, figures, secrets) before it goes out. Keep it in
`never-public.md`, one item per line.
