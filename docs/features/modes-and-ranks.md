# Modes and ranks

| Mode      | What it is                                                                                          |
| --------- | --------------------------------------------------------------------------------------------------- |
| Creative  | Everything is free, flying, no damage                                                               |
| Survival  | Gather, craft, fight, health                                                                        |
| Adventure | Survival without building                                                                           |
| Spectator | A ghost: fly through blocks, open Items, place and break blocks, and spawn creatures to trap people |

| Rank       | May                                                           |
| ---------- | ------------------------------------------------------------- |
| Headmaster | Everything, including giving and taking powers                |
| Operator   | Commands, building and changing lower ranks                   |
| Member     | Build, and use commands once allowed ("let sam use commands") |
| Visitor    | Only open doors                                               |

The person who made the world starts as operator and can say "make me headmaster" at any time.

**How it works.** `ranks.js` answers what a rank may do. The host checks every request again in `net/messages.js`. `player/tools.js` lets spectators place blocks from inside a wall.
