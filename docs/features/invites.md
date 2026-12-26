# Inviting players

This is how it works on the Claude page. At [the game's own address](../HOSTING.md) friends come in by [link](links-and-public-worlds.md); playing while the owner is away is the same in both.
**What it does.** The big **Invite friends** button on the start menu brings a friend into your world by name. The friend opens the game, picks **Join a friend** and types a name. You type the same name, choose the world and press Invite. Your world starts and your friend comes in by themselves. The pause menu (M) has the same form for the world you are playing.

**An invitation lasts.** Whenever you play that world, it opens by itself for the players you invited, and they get a button on Join a friend. They are not pulled in a second time. Remove in this form takes an invitation back; a friend who is in the world at that moment stays until they leave. [Remove in the pause menu](links-and-public-worlds.md) sends them out for good.

**Who sees the world.** Only invited players. "Open this world to friends" in the pause menu still opens it to everybody who can open the game page, until you quit. Everybody enters as a member.

**While you are alone** in an open world, the menu still pauses the game.

**While the owner is away.** Friends with an invitation can come in without the owner. When inviting, the owner chooses for each friend whether they may build then ("May build while I'm away"); the others may look around and open doors. The choice can be changed later in the same form.

- The first friend who comes in runs the world, as a host does. Others join them.
- When somebody comes who ranks higher (the owner, or a friend who may build while only a visitor is there), the world is handed over: everybody goes to the menu for a few seconds and comes back in by themselves.
- What friends built is saved online and is put into the owner's world the next time the owner opens it. The owner is told who built. If both changed the same block, the owner's change counts.
- Before that, the version from before is kept: up to 3, listed on Invite friends with a **Go back** button. Going back keeps the version of that moment too.
- Friends' own things (backpack, powers, place) are never saved in the owner's world, nor the other way round.

**How it works.** `net/invites.js` has the rules, `ui/invite-screen.js` the form, and `net/connection.js` opens the world and shows it in the lobby. A player waiting on Join a friend shows their name and player id there. The invitation is saved in the world record as `guests`, and the friend's browser keeps its own list in `store.invites`.

For playing without the owner, `net/away.js` decides who runs a world and hands it over, `net/online.js` reads and writes the online store, `core/world-parts.js` says which part of a world is shared and puts two versions together, and `core/pack.js` makes it small. Worlds without invitations are never put online.

**What the page has to declare.** Do this before publishing code that uses it. The store's rules are what stops a friend from changing the owner's save:

```json
{
  "room": { "topics": { "g": "interact" } },
  "sample": {},
  "ui": { "claims": "all" },
  "user": {},
  "downloads": true,
  "db": {
    "rules": [
      { "path": "worlds", "read": "interact", "write": "owner" },
      { "path": "worlds/{self}", "read": "interact", "write": "interact" },
      { "path": "away", "read": "interact", "write": "owner" },
      { "path": "away/{self}", "read": "interact", "write": "interact" },
      { "path": "runs", "read": "interact", "write": "interact" }
    ]
  }
}
```

**Limits.**

- The owner must share the game page with friends first, as Editor when they are outside the owner's Claude organization, as Contributor when they are inside it. Editors can also change the page itself.
- An invitation belongs to the friend's browser, not to the name. In another browser they need a new one. Coming in while the owner is away needs the friend's account, which is stored when they are invited; somebody invited before this existed has to be invited once more.
- It keeps the world out of other people's lists, but it is no lock against somebody who changes the game's code. Everybody who may use the page can also read the online saves.
- Saving online happens every 20 seconds and on leaving. A page that is closed suddenly can lose the last seconds.
- If the online store can't be reached, the owner plays the copy in their browser, and both are put together next time.
- At most 40 invited players for each world.

**Tests.** `npm run test:invites` and `npm run test:away`, each with an owner and two friends over a stand-in for the real connection and store.
