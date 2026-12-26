# Multiplayer and saving

**Friends.** [Invite players](invites.md) by name from the start menu, or open the world to everybody on the page: Menu, "Open this world to friends". Friends open the same page, choose Join a friend, and enter as members. The owner must share the page with them first. Invited friends can also come in [while the owner is away](invites.md); only those worlds are saved online, all others stay in the browser.

**Saving.** Worlds save in the player's own browser every 15 seconds and on leaving. They don't move between computers, and clearing the browser's data deletes them. In a friend's world, your browser remembers only your powers and starting place.

**How it works.** `net/connection.js` joins the room, `net/sync.js` sends regular updates, `net/messages.js` handles messages, `session.js` saves and loads, and `core/storage.js` writes to the browser.

Blocks raised by a power move are never saved ([Powers](powers.md)).

Moss belongs to the browser that grew it, and is saved with the world ([Gloomroot](gloomroot.md)).

A world also saves which [PowerSchool](powerschool.md) it has and how often you beat each [teacher](teachers.md). In a friend's world your browser remembers your wins, and the host's school counts. Teachers themselves are never saved or sent.

**Limits.** Invented weapons and chest contents are not shared with friends.
