# Typed traps

**What it does.** Inside your own open Frost Realm, plant domain or Gloom Domain, or in your own [private dimension](private-dimension.md), you type what a trap should do and it does that, in the order of your words: "make a trap that sucks them in and then explodes them out and starts burning them". Type it in the box on P (moss, plants) or J (ice), or with T. It needs no permission for commands.

- **It goes where you look** and waits. Only you see where, as a ring of glowing cubes. It can be set off after one second.
- **The first creature or player who steps on it** sets it off, together with everybody within 3 blocks, or 8 blocks when it sucks in. You read whom it caught. It works once.
- **"make a trap"** without more holds for 6 seconds. "make a trap around sam" still closes around Sam at once.
- **"remove my traps"** takes them away. You can have 20. The oldest goes for the next one.

| Step               | Words, for example             | What it does to a player                                                  |
| ------------------ | ------------------------------ | ------------------------------------------------------------------------- |
| Suck in            | suck, pull, drag               | Pulls them to the middle                                                  |
| Hold               | hold, catch, grab, stick       | 4 seconds, in claws of moss, ice or vines                                 |
| Freeze             | freeze, ice                    | 4 seconds, in ice                                                         |
| Squeeze            | squeeze, crush, smash          | 3 damage                                                                  |
| Hit                | hurt, spikes, shock, lightning | 4 damage                                                                  |
| Throw up           | throw, launch, push            | High into the air                                                         |
| Explode            | explode, blow up, bomb         | Throws them out, 5 damage. Breaks no blocks                               |
| Drop into a pit    | pit, hole, fall, bury          | 5 blocks deep. After 6 seconds they are out again and the ground is whole |
| Burn               | burn, fire, lava               | 6 seconds, water puts it out                                              |
| Poison             | poison, venom, acid            | 6 seconds                                                                 |
| Infect             | infect, corrupt                | In a Gloom Domain they turn into your servant. Elsewhere poison and slow  |
| Slow, dizzy, blind | slow, spin, blind              | 6 seconds                                                                 |

- Up to 8 steps. "for 5 seconds" sets the time of the step before it, up to 10 seconds for holding and freezing and 20 for the others. "without fire" leaves something out.
- What moves somebody waits until they are let go. Everything else happens while they are held.
- **Words it doesn't know:** it names them. If it knows none of them it makes nothing, and never something else. On the Claude page Claude is asked first.

**Who is safe.** You, your own golems and servants, whoever is [immune](immunity.md) to your domain, ghosts, and a headmaster in creative mode. Damage does nothing in creative mode. The [energy eye](energy-eye.md) gives time to step away.

**How it works.** `commands/trap-words.js` reads the words, `data/trap-steps.js` has the steps and when each begins, `commands/trap-orders.js` puts the trap down, `player/order-traps.js` does everything else. The host watches the traps, moves creatures and shows the looks. A player who is caught gets one message with all steps, and their own game does them (`net/trap-messages.js`).

**Limits.** Traps aren't saved. They go with the domain, when their maker leaves the world, and when everybody travels. A pit can't be dug through what a domain has grown, chests, doors or moss.
