# Energy eye

**What it does.** Comes with energy, or from a headmaster ("give me the energy eye").

- **Danger.** When an attack is about to hit you, everything within 30 blocks gets 1,000 times slower for 10 seconds, so it hangs nearly still, and a red marker points at the danger. You keep moving, building, shooting and using powers at full speed. The power panel counts the seconds. After that the attack goes on: it hits if you are still in its way. One attack does this once; the next one starts another 10 seconds.
  - **Shots** by creatures and teachers, when they are about a second away.
  - **Rockets** of [Rocket Fists](rocket-fists.md) that will come close enough to hurt you.
  - **Teachers in a battle,** when they mark a place, throw something or send a wave.
  - **Other players:** a hit, bursting golems, Snowcrown's freeze, the ice of a Frost Realm and Stormcaller's lightning only reach you after the slow motion. Get 2.5 blocks away in that time and they miss.
  - **Tornadoes** of [Stormcaller](storm.md): you see them early, and roots hold you to the ground until they have passed.
  - **Angry creatures** within about 5 blocks. They can't bite while they are held. The same creature counts again 4 seconds after the slow motion.
- **With friends.** Everybody within 30 blocks of you is slowed down too, and gets a message that says why. Somebody further away notices nothing, and neither does anyone else who has the eye. Slow motion in a battle with a teacher is only yours.
- **Finding.** Press I and type what you want: a place, a player, a chest, a creature, a block, fruit or a portal. A marker shows the direction and distance until you choose "Stop looking".

**How it works.** `player/eye.js` watches for danger and searches. `player/slow-time.js` slows things down: each game tells the others that its eye sees danger (`e` in the presence, `net/sync.js`), and slows the part it runs itself. `ui/finder.js` is the box to type in. `ui/markers.js` draws the pointers.

**Adding an attack.** Whatever lets a player hurt another at once must go through `seeComing(name, land)` in the game of the one who is hit. A friend's shot that can hurt the local player needs `threat: 1`. Things that move by themselves multiply their time by `speedAt(point)`, or `sharedSpeedAt(point)` when the host runs them for everybody.

**Limits.** The day, the weather and growing moss are not slowed down. Friends hear about slow motion about a tenth of a second late. Friends who are held can still look around. Wearing down over time, such as in a Frost Realm, can't be dodged. The finder searches the dimension you are in. `npm run test:eye` checks all of this.
