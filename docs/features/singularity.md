# Singularity

**What it does.** A power over every player in the world: potions, teleporting, dodging and Demons. Only the headmaster can hand it out: "give sam singularity" (the headmaster can take it too). It isn't on the PowerSchool list. It starts at level 1, and like every power only one operator, member or visitor can have it.

| Key | Move              | Does                                                                                                       | Wait at level 10 |
| --- | ----------------- | ---------------------------------------------------------------------------------------------------------- | ---------------- |
| Z   | Potion Table      | Type any potion and who gets it. Your own works at once; anybody else you touch or punch                   | 4 s              |
| X   | Marked Teleporter | Give the spot where you stand a name, or send a player to one of your spots if they sign                   | 3 s              |
| C   | Future Sight      | For a minute every hit on you misses, and you stand behind whoever tried                                   | 72 s             |
| H   | Demon             | Level 10: type a name, and that player has every good effect for ten minutes, or until they're knocked out | 36 s             |

The wait is longer at lower levels, 126 seconds for Future Sight at level 1.

**Potions for others need a touch.** Somebody else has to be within 30 blocks when you brew it. Then the potion is in your hand for 30 seconds, and the power panel says for whom. Walk into them or punch them and it works, for a minute. After 30 seconds it goes flat. The host checks that you are next to them. Spots and Demons still work at any distance, but no spot reaches into or out of a domain.

**Nobody can refuse** a potion or a Demon, not even the headmaster or somebody with the energy eye. Only ghosts (spectators) are left alone. The bad effects can knock somebody out, except in creative mode.

**Potions.** The game knows a few hundred words itself: speed, frog, invisibility, fire resistance, poison, anvil, "everything bad". On the game page Claude works out any other word. What it can put into a potion is this:

| Good                                                          | Bad                                                   | At once                        |
| ------------------------------------------------------------- | ----------------------------------------------------- | ------------------------------ |
| Speed, high jump, strength, stone skin (half damage), healing | Slow, weak, glass skin (more damage), heavy           | Heal, cure                     |
| Unseen by creatures, fireproof, night sight                   | Poison, burning (water ends it), dizzy, blind, frozen | Harm (10 health), launch, home |

Frozen lasts at most 4 seconds, with a pause of 10 seconds before somebody can be frozen again, so nobody is held for ever.

**No all-in-one potions.** There is no God Potion, Super Potion or "everything good". A potion does at most two good things that last. The table says so when somebody asks for more, the host cuts a potion down that comes from an older or changed game, and "super speed" is just speed.

**Teleport contracts.** To send somebody else to a spot, they have to sign a contract first, one for each teleport. A card shows them who wants to send them where. K or Sign takes them there, N or Refuse doesn't, and after 30 seconds the contract runs out. You hear what they chose. They can go on playing while they decide.

Between the headmaster and whoever has Singularity there always is a contract, in both directions. They are never asked, and the setting changes nothing between them. A creator who gave themselves a lower rank is asked like everybody else.

Everybody has a setting, under Menu, Settings, or typed as a command:

| Setting        | Command                | Does                                                      |
| -------------- | ---------------------- | --------------------------------------------------------- |
| Ask me         | "contracts ask me"     | Asks every time. This is how it starts                    |
| Always on      | "contracts always on"  | Signs every contract, from everybody, until you change it |
| Always off     | "contracts always off" | Refuses every contract until you change it                |
| On (next one)  | "contracts on"         | Signs the next one, then asks again                       |
| Off (next one) | "contracts off"        | Refuses the next one, then asks again                     |

It is saved in the browser and counts in every world. Visitors have it too.

Guesses the owner has not confirmed: a contract is for one teleport, it starts at Ask me, and it runs out after 30 seconds.

**Marks.** Up to 12 spots with names, saved with the world. A crystal floats over each one, and only you see it. You can only send players to spots in the dimension they are in.

**Not in a domain.** Nobody can be teleported into, out of or inside a Frost Realm, Plant Domain or Gloom Domain, not even by its maker. That goes for spots, also when the contract was signed before the domain opened, for a potion of home, and for the jump of Future Sight, where hits only miss. In somebody else's domain nothing of Singularity works, like [every other ability](powers.md).

**Future Sight.** The hit misses, you appear right behind the attacker and look at them, and they can't move for 3 seconds. Then you click to hit. Your normal hits hurt other players during those seconds, which they don't do otherwise. It works on creatures, whoever shot something, teachers in a battle and other players. An explosion just misses. With the [energy eye](energy-eye.md) both happen together: you jump, and the slow motion starts in the same moment. Not dodged: the moss trap of [Gloomroot](gloomroot.md), tornadoes, realms that close around you, potions, and poison that is in you already.

**No flying.** No potion makes anybody fly, and being a Demon doesn't either. The table says so when somebody types it. A flying power, a flying suit and creative mode still work.

**Demons.** There can be any number. A Demon has a ring of dark horns and glowing eyes, so everybody sees who is one. Whoever a Demon hits gets every bad effect for 25 seconds. A creature loses all its health in about 12 seconds. It ends by itself after ten minutes of play in that world, and the Demon sees the time left. A Demon who leaves is still one when they come back in time.

These end it too: being knocked out, "stop being a demon" by the Demon itself, and "end sam's demon" or "end all demons" by the headmaster or whoever has Singularity. The Demon box lists them too. In creative mode nobody is knocked out, so there the commands are the only way.

**The class.** Professor Vantwell teaches it under the entrance hall of the PowerSchool, see [classes and teachers](teachers.md).

**How it works.**

- `data/effects.js` lists every effect, `data/potions.js` the words for them, and `player/potion-lookup.js` asks Claude about the others.
- `player/effects.js` runs the effects in the game of whoever has them. Its header says which file carries out each one.
- `player/singularity.js` has the rules for Z, X and H, and `ui/singularity-boxes.js` the three boxes to type in.
- `player/contracts.js` has the contracts and the setting, `ui/contract-card.js` the card. The host keeps each offer and only teleports after the answer of the player it is for.
- `player/future-sight.js` dodges. `sidestep()` in `player/eye.js` asks it before every hit, with or without the eye, so an attack that already asks the eye works by itself.
- `player/demon.js` keeps the list of Demons. The host saves it with the world.
- With friends, the host decides. `net/singularity-messages.js` asks it for a potion, a teleport or a Demon. The host checks that the sender owns the power, and tells the game of the player it is for.
- `entities/singularity-look.js` draws horns, crystals and the small cubes around everybody under a potion.

**To add an effect:** a line in `data/effects.js`, words for it in `data/potions.js`, and what it does in `player/effects.js`.

**Limits.** One contract at a time for each player: a second one is turned away until they answered the first. Each game runs its own effects, so somebody who changes their game's code could ignore a potion. In a battle, teachers still see you when you are unseen.

**Tests.** `npm run test:singularity`.
