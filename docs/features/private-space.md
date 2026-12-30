# Private space

**What it does.** Inside your own Frost Realm, plant domain or Gloom Domain you choose a part that is only for you. Nothing gets in until you let it.

**Making one.** Press O inside your open domain (on an iPad: Private space, top left) where one corner should be. Go to the opposite corner and press O again. A frame shows what you get, red where it doesn't fit. The space between the corners becomes a box of warm light.

- It is as high as your corners are apart, and at least 6 blocks. Fly up before the second O to make it higher. It also goes 2 blocks into the ground.
- O twice in the same place stops. "make a private space" is the same as O.

**Who stays out.** Everybody and everything except you: other players, also the headmaster, your own golems and servants, and wild creatures. Whoever is inside when it opens is pushed out.

- Whatever falls on it lands on top.
- Creatures' shots, other players' shots, explosions, bites and hits stop at its edge.
- The domain's blocks go: its ice, plants, roots and all moss inside are cleared when it opens, and none grow in later. The ground stays, and so does what players built there before.
- Nobody outside can break, place or use blocks in it, not with a command either. You can.
- Only ghosts (spectator mode) can go in. Moss traps inside open, and whoever they held is pushed out.

**Letting in.** Press O again. There is a button for every other player, one for your golems and servants, and one for wild creatures. Tap it again and they have to leave. In words: "let sam in", "let everyone in", "let my golems in", "keep sam out", "remove my private space". None of it needs permission for commands.

**Whoever is let in is safe there.** The cold, the moss, the plants and the hunting golems leave them alone. Their own powers still don't work, because it is still your domain.

**Limits.**

- One for each domain. O, then "Choose new corners", moves it, and those you let in may still come in.
- It lies fully inside the domain and can't cover the glowing heart, which is the way out for the others.
- It goes away with the domain and is never saved.

**How it works.**

- `world/private-space.js` has the rules: `realm.space`, who may enter, what stops at the edge, and moving creatures out (host).
- `player/private-space.js` carries out what its maker asks for, on the host, and keeps the local player out of somebody else's.
- `ui/space-box.js` is the box, `commands/space-orders.js` the typed words and `entities/space-look.js` the walls. The frame while you choose is the one of "select" (`player/selecting.js`).
- With friends the host decides (`space` in `net/snow-messages.js`) and sends the spaces along with the open domains. As with domains, every player's own game keeps that player out.

**Guesses, easy to change.** It keeps out other players too, not only what belongs to the domain. Whoever is let in is sheltered from the domain. It can't cover the heart (`HEART_ROOM` in `player/private-space.js`). It is at least 6 blocks high (`LEAST_HEIGHT` in `world/private-space.js`).

**Tests.** `npm run test:private-space`.
