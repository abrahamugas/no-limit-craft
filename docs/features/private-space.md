# Private space

**What it does.** Inside your own Frost Realm, plant domain or Gloom Domain you choose a part that is only for you. Nothing gets in until you let it.

**Making one.** Press O inside your open domain (on an iPad: Private space, top left). Choose Small, Normal, Big or Giant: 10, 18, 32 or 60 blocks from side to side. Then "Choose where", look at a place and punch, or "Right here, around me". It is a dome of warm light, and red where it doesn't fit. "make a big private space" works too.

**Who stays out.** Everybody and everything except you: other players, also the headmaster, your own golems and servants, and wild creatures. Whoever is inside when it opens is pushed out.

- Creatures' shots, other players' shots, explosions, bites and hits stop at its edge.
- Nobody outside can break, place or use blocks in it.
- Only ghosts (spectator mode) can go in, and whoever is held in a moss trap stays where they are.

**Letting in.** Press O again. There is a button for every other player, one for your golems and servants, and one for wild creatures. Tap it again and they have to leave. In words: "let sam in", "let everyone in", "let my golems in", "keep sam out", "remove my private space". None of it needs permission for commands.

**Whoever is let in is safe there.** The cold, the moss, the plants and the hunting golems leave them alone. Their own powers still don't work, because it is still your domain.

**Limits.**

- One for each domain. A new place moves it, and those you let in may still come in.
- It lies fully inside the domain and can't cover the glowing heart, which is the way out for the others.
- It goes away with the domain and is never saved.

**How it works.**

- `world/private-space.js` has the rules: `realm.space`, who may enter, what stops at the edge, and moving creatures out (host).
- `player/private-space.js` carries out what its maker asks for, on the host, and keeps the local player out of somebody else's.
- `ui/space-box.js` is the box, `commands/space-orders.js` the typed words and `entities/space-look.js` the dome.
- With friends the host decides (`space` in `net/snow-messages.js`) and sends the spaces along with the open domains. As with domains, every player's own game keeps that player out.

**Guesses, easy to change.** It keeps out other players too, not only what belongs to the domain. Whoever is let in is sheltered from the domain. It can't cover the heart (`HEART_ROOM` in `player/private-space.js`).

**Tests.** `npm run test:private-space`.
