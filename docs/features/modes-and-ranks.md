# Modes and ranks

| Mode      | What it is                                                                                          |
| --------- | --------------------------------------------------------------------------------------------------- |
| Creative  | Everything is free, flying, no damage                                                               |
| Survival  | Gather, craft, fight, health                                                                        |
| Adventure | Survival without building                                                                           |
| Spectator | A ghost: fly through blocks, open Items, place and break blocks, and spawn creatures to trap people |

| Rank       | May                                                           |
| ---------- | ------------------------------------------------------------- |
| Headmaster | Everything, including choosing operators and giving powers    |
| Operator   | Commands, building, and making friends member or visitor      |
| Member     | Build, and use commands once allowed ("let sam use commands") |
| Visitor    | Only open doors                                               |

**Headmaster.** Only the person who made the world can be headmaster, and they start as one. They can play with a lower rank ("make me member") and come back at any time ("make me headmaster"). Nobody else can become headmaster: not by typing it, not by being given it and not by copying a player with Mimic.

**Abilities work on the headmaster** like on anybody else, except in creative mode: then no order of a domain touches them and moss never turns them (`isSafeHeadmaster()` in `ranks.js`). Every new ability should follow this.

**Operators.** Only the headmaster can make somebody an operator ("make sam operator") or take that back.

**Older worlds.** The creator used to start as operator. The first time such a world is opened, that becomes headmaster. A creator who had chosen member or visitor keeps that. Friends' ranks were never saved, so everybody else joins as a member.

**How it works.** `ranks.js` answers what a rank may do. The host checks every request again in `net/messages.js` with the same `rankRefusal()`, using the rank it has written down for that player. A friend's game also reads "headmaster" from any message as operator. `player/tools.js` lets spectators place blocks from inside a wall.
