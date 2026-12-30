# Multiplayer and saving

**Friends.** At [the game's own address](../HOSTING.md) they come in by [link or from the public list](links-and-public-worlds.md). On the Claude page: [Invite players](invites.md) by name from the start menu, or open the world to everybody on the page: Menu, "Open this world to friends". Friends open the same page, choose Join a friend, and enter as members. The owner must share the page with them first. Invited friends can also come in [while the owner is away](invites.md); only those worlds are saved online, all others stay in the browser.

**Saving.** Worlds save in the player's own browser every 15 seconds and on leaving. At the game's own address they are also [saved in the player's account](accounts.md). Elsewhere, clearing the browser's data deletes them. To keep a backup or move one to another computer, [save it to a file](world-files.md). In a friend's world, your browser remembers only your powers and starting place.

**How it works.** `core/service.js` finds the connection, Claude's or [our own server's](../HOSTING.md), `net/connection.js` joins the room, `net/sync.js` sends regular updates, `net/messages.js` handles messages, `session.js` saves and loads, and `core/storage.js` writes to the browser.

Blocks raised by a power move are never saved ([Powers](powers.md)).

Moss belongs to the browser that grew it, and is saved with the world ([Gloomroot](gloomroot.md)).

A world also saves which [PowerSchool](powerschool.md) it has and how often you beat each [teacher](teachers.md). In a friend's world your browser remembers your wins, and the host's school counts. Teachers themselves are never saved or sent.

[Chests](chests.md) are saved with the world: what everybody shares, and what each player keeps in private ones.

**Limits.** Invented weapons are only shared by putting them in a chest.
