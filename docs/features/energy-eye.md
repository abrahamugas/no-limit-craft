# Energy eye

**What it does.** Comes with energy, or from a headmaster ("give me the energy eye").

- **Danger.** Just before anything hits you, everything within 30 blocks gets 1,000 times slower for 10 seconds, so it hangs nearly still, and a red marker points at the danger. You keep moving, building and using powers at full speed. What you shoot hangs in the air too, rockets included, and flies on when slow motion is over. The power panel counts the seconds. After that the attack goes on: it hits if you are still in its way. **Every single hit** gets its own 10 seconds first, also when several come together or straight after each other. While time is slow nothing can hurt you, not even if you walk into it.
  - **Shots** by creatures and teachers, half a second before they arrive. If you step back into the way of one that you dodged, you get slow motion again.
  - **Bites,** every one of them, the moment a creature reaches you. An angry creature within about 5 blocks only gets a marker.
  - **Rockets** of [Rocket Fists](rocket-fists.md), friends' **party rockets** and other **explosions** (bombs too): get out of their reach and they miss.
  - **Teachers in a battle,** when they mark a place, throw something or send a wave.
  - **Other players:** a hit, bursting golems, Snowcrown's freeze, poison ivy, the ice of a Frost Realm, the plants of a Plant Domain and Stormcaller's lightning only reach you after the slow motion. Get 2.5 blocks away in that time and they miss.
  - **A Frost Realm, Plant Domain or Gloom Domain** warns before it catches you. They reach 156 blocks, the Gloom Domain 312, so you only get out if you were near its edge or are fast. Once it has caught you the eye is [canceled](powers.md) with your other abilities, and J does nothing in there from the start.
  - **Tornadoes** of [Stormcaller](storm.md): you see them early, and roots hold you to the ground until they have passed.
- **With Future Sight** of [Singularity](singularity.md) you jump behind the attacker and time slows down in the same moment.
- **Against [Alchemy](alchemy.md)** it warns of fists out of the ground and of the golden circle.
- **Slowing down time yourself.** J, or the button under the eye in the power panel, slows down time at once, with or without danger, in the same way: 1,000 times slower for everything within 30 blocks but you. It stays slow until you press J again, without a time limit or a waiting time. Pressed during slow motion that the eye started, it makes that last until the next press. When you end it, attacks that you had more than 3 seconds to see go on and hit if you are still in their way; one from the last moment gets its own 10 seconds. The eye itself can't be switched off: without J it still catches every attack. In your own Frost Realm J is for [orders to the ice](snowcrown.md), so press Shift+J there. At most 200 shots hang in the air; then the oldest disappear.
- **With friends.** Everybody within 30 blocks of you is slowed down too, and gets a message that says why. With J that lasts as long as you like. Somebody further away notices nothing, and neither does anyone else who has the eye. Slow motion in a battle with a teacher is only yours, also with J.
- **Finding.** Press I and type what you want: a place, a player, a chest, a creature, a block or a portal. A marker shows the direction and distance until you choose "Stop looking".

**How it works.** `player/eye.js` watches for danger and searches. `player/slow-time.js` slows things down: each game tells the others that its eye sees danger (`e` in the presence, `net/sync.js`), and slows the part it runs itself. `ui/finder.js` is the box to type in. `ui/markers.js` draws the pointers.

`toggleSlowTime()` in `player/eye.js` is what J does; `player/input.js` decides between the eye and the ice.

**Adding an attack.** Whatever can hurt a player must ask the eye in the game of the one who is hit: `seeComing(name, land, area)` for what hits at once, or `foresee(key, news)` for something that touches them. The eye then holds it back until it had its slow motion. A friend's shot that can hurt the local player needs `threat: 1`, and `blast: 1` if it explodes (`x: 1` in the "shot" message). Things that move by themselves multiply their time by `speedAt(point)`, or `sharedSpeedAt(point)` when the host runs them for everybody.

**Limits.** The day, the weather and growing moss are not slowed down. Friends hear about slow motion about a tenth of a second late. Friends who are held can still look around. These can't be dodged: the cold inside a Frost Realm once it has caught you, being frozen or poisoned already, ice that steals an item, and the potions and teleports of Singularity. Lava, prickly blocks and falling out of the world are no attacks and give no warning. With an angry creature on your heels time is slow most of the time, for friends nearby too. The finder searches the dimension you are in. `npm run test:eye` checks all of this.
