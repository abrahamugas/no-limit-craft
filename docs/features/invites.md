# Inviting players

**What it does.** The big **Invite friends** button on the start menu brings a friend into your world by name. The friend opens the game, picks **Join a friend** and types a name. You type the same name, choose the world and press Invite. Your world starts and your friend comes in by themselves. The pause menu (M) has the same form for the world you are playing.

**An invitation lasts.** Whenever you play that world, it opens by itself for the players you invited, and they get a button on Join a friend. They are not pulled in a second time. Remove takes an invitation back; a friend who is in the world at that moment stays until they leave.

**Who sees the world.** Only invited players. "Open this world to friends" in the pause menu still opens it to everybody who can open the game page, until you quit. Everybody enters as a member.

**While you are alone** in an open world, the menu still pauses the game.

**How it works.** `net/invites.js` has the rules, `ui/invite-screen.js` the form, and `net/connection.js` opens the world and shows it in the lobby. A player waiting on Join a friend shows their name and player id there. The invitation is saved in the world record as `guests`, and the friend's browser keeps its own list in `store.invites`.

**Limits.**

- The owner must share the game page with friends first, as Editor when they are outside the owner's Claude organization, as Contributor when they are inside it. Editors can also change the page itself.
- An invitation belongs to the friend's browser, not to the name. In another browser they need a new one.
- It keeps the world out of other people's lists, but it is no lock against somebody who changes the game's code.
- At most 50 invited players for each world.

**Tests.** `npm run test:invites`, with an owner and two friends.
