# Links, public worlds and removing players

At [the game's own address](../HOSTING.md) friends with a link need no account; everybody else [logs in](accounts.md). This page says who can come into a world there. On the Claude page friends are [invited by name](invites.md) instead; only removing works in both places.

**Private or public.** Every world has a setting, "Who can come in", which its creator can change at any time. New worlds are private.

- **Private:** only people with a link.
- **Public:** also on the list "Public worlds" under Join a friend, for everybody. The creator chooses what people from that list can do: look around (visitor) or build (member). It starts on look around.

**Links.** Invite friends, choose what friends with the link can do, and press Make invite link. The link is short, like `play.nolimitcraft.workers.dev/k7m2qx9d`, stands at the top of the form and is copied right away. Copy link copies it again. Email invite opens the player's own mail app with the text filled in, and does nothing on a computer without one.

- A link always gives the rank that was chosen for it: visitor or member. A world can have several.
- It works until it is turned off. Friends who already came in can still come back.
- Whoever opens it types a name, and is in.
- The creator can change what a single friend can do; no link changes that again.

**While the creator is away.** Friends from a link can come in. They build only if their link allows it. For people from the public list there is a setting: look around only (it starts there), nobody comes in, or the same as always. How the world is passed on and put together again is described in [Inviting players](invites.md).

**Remove.** The pause menu (M) has Remove beside every player, and asks once more. The player goes back to their menu and can't return, with any link. "Let back in" undoes it. Only the creator can remove.

**How it works.** `net/sharing.js` has the settings and coming in, `net/removing.js` removing, `ui/share-screen.js` and `ui/join-screen.js` the screens. The server decides (`server/rules.js`); the world record keeps a copy in `access`, `guests` and `blocked`. A code has 8 letters and digits, without the ones that look alike. After 15 wrong codes a browser waits 10 minutes.

**Guesses the owner has not confirmed.** New worlds start private.

**Limits.**

- Friends need no account, so a removed player who clears the browser's data counts as somebody new. In a private world they still need a link: turn off the one they had.
- On the Claude page Remove works through the players' own games. It is no lock against somebody who changes the code.
- Names of public worlds are not checked.

**Tests.** `npm run test:server`: an owner and three friends on a real copy of the server. `npm run test:files` also removes a player on the Claude page.
