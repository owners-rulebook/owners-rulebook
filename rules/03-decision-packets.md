# Rule 3: A real choice arrives as one question with a recommended answer

**The rule.** When an agent needs a decision that the register does not hold
and that is not small and safe, it writes a decision packet: one question,
two to four options, what happens with each, and the option it recommends.

**Why.** "What do you think?" costs you a long think. "Pick A, B or C; I
recommend B because..." costs you a moment. The agent does the thinking; you
keep the authority.

## A good packet

- Asks one question, verb first, in about twelve words.
- Gives each option one sentence on what happens if you pick it.
- Recommends one option and says why in two sentences.
- Names the register key your answer will be stored under.
- Says what the agent does while it waits. While you wait, the agent may
  outline the options in the packet. Applying an option waits for your
  answer. (Small, safe changes have their own path: a standing default you
  can veto, rule 2.)

Save each packet as `packets/<id>.md`, with ids `P1`, `P2` and so on.

Template: [../templates/decision-packet.md](../templates/decision-packet.md).

## After you answer

The agent writes your answer into the register under the named key, with
`do_not_reask: true` unless you said otherwise, and closes the packet. The
register is fenced (rule 5), but your answer to a packet is the yes for that
one register entry and nothing else; the receipt cites `packet:<id>`. The
same question never comes back.
