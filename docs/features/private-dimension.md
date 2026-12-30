# Your own dimension

**What it does.** When you open a Frost Realm, a plant domain or a Gloom Domain, a ring of glowing blocks with a turning swirl stands next to you. Walk into it, and you are in a dimension of your own, made of what your domain is made of. What you build there is saved.

| Domain       | Dimension       | Land                                                |
| ------------ | --------------- | --------------------------------------------------- |
| Gloom Domain | Gloom Dimension | Dark rock, Gloomroot and glowing roots, always dusk |
| Frost Realm  | Frost Dimension | Snow, ice and spires with a light in the tip        |
| Plant domain | Plant Dimension | A meadow with giant flowers and round trees         |

**Who can go in.**

- Whoever has the power of that domain. Everybody goes to their own dimension, also through somebody else's portal.
- The headmaster, into the dimension of whoever opened the domain.
- A friend you let in, for one visit. They right-click the portal, and then you look at them and press C. After they have left they have to ask again.
- While a friend waits at the portal your domain doesn't wear them down for 25 seconds, once for each domain. After the visit that domain leaves them alone.

**You control it.** Type anything: night, rain, low gravity, a giant castle, ten cows, turn the ground into gold. It happens only in there, and needs no permission for commands. What changes the whole world (powers, "undo", travelling, the Tickler, game modes) still does. Friends you let in can build, but typing is up to you.

**The order boxes work here too,** without an open domain: J for the ice in your Frost Dimension, P for the moss in your Gloom Dimension and P for the plants in your Plant Dimension. You need the power of that kind, and it has to be your own dimension. Whatever is no order for them is carried out like anything you type with T. The moss can't turn a player into a servant here.

**Going back.** Walk into the portal in there, right-click it, or type "leave" or "go home". You come out at your domain's portal, or where you went in when the domain is closed. Guests come out at the start. If you fall off the edge you are back in the middle.

**Limits.** 24 dimensions in each world. An island is 220 blocks from side to side, in a box of 256 blocks, 512 high. No domain can be opened in one.

**How it works.**

- `world/pockets.js` has the list (`W.pockets`), who may do what, and splitting them from the land when a world is saved. They are part of the same map, far beside the land, because travelling to a real dimension takes everybody along. Their blocks have numbers of their own from `FIRST_POCKET_CELL` up, so nothing in older worlds changes.
- A saved world keeps all of them in `dims.private`, so they are the same whichever dimension the world is in.
- `world/pocket-land.js` makes the land, `world/portal-ring.js` the rings, `entities/portal-look.js` the swirl.
- `player/pockets.js` is going in and out, knocking and letting in. With friends the host decides.
- `openRealm()` in `world/frost-realm.js` puts the portal 8 blocks from the middle, on the side its maker looks at. It is put back with the rest when the domain ends.

**Guesses, easy to change.** One dimension for each player and kind of domain. The headmaster needs no permission. What is built there stays. Nothing wild lives there.

**Tests.** `npm run test:private-dimension`, and the boxes in `npm run test:plant-orders`.
