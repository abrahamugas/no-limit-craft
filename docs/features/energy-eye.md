# Energy eye

**What it does.** Comes with energy, or from a headmaster ("give me the energy eye").

- **Danger.** When a shot is about to hit you, or an angry creature is within about 5 blocks, the world slows to a third of its speed for 1.8 seconds and a red marker points at the danger. It then rests for 6 seconds.
- **Finding.** Press I and type what you want: a place, a player, a chest, a creature, a block, fruit or a portal. A marker shows the direction and distance until you choose "Stop looking".

**How it works.** `player/eye.js` watches for danger and searches. `ui/finder.js` is the box to type in. `ui/markers.js` draws the pointers.

**Limits.** With friends connected the warning shows, but time does not slow down, because everybody shares one world. It searches the dimension you are in.
