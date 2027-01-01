# Accounts

At [the game's own address](../HOSTING.md) everybody has an account with a user name and a password. There is no email and no other service. The Claude page and `npm run dev` have no accounts and start on the start page.

**The login page** comes first. "New here? Make an account" turns it into the form for a new one. A user name has 3 to 16 letters, numbers, `_` or `-`, capitals don't matter, and other players see it as the player's name. A password has at least 8 characters. The browser stays logged in until Log out.

**Friends with a link need no account,** as the owner chose. They type a nickname and are in. Afterwards they see the login page, with "Go to a friend's world" to come back. Public worlds are listed only for people who are logged in.

**The start page** has one big Play button for the world played last, then New world, Invite friends, Join a friend and [Add friend](friends.md), then the worlds. The mailbox is in the top right corner. "..." beside a world has Save to file and Delete. Open a world file is on the New world page. Settings, the user name and Log out are at the bottom. The Claude page has the same start page without the name.

**Worlds follow the player.** Whoever logs in on another computer finds the same worlds there, with backpack, powers and position, and the worlds friends invited them to. Settings stay with each computer.

- A world is saved online when it is left, and about every 30 seconds while something changes.
- Opened on a second computer, it stops on the first one, which saves and goes to the menu.
- If a world was changed on two computers, for example while one was offline, both are kept. The second is called "... (copy)".
- A browser keeps about 5 MB for the game, all worlds together. One changed block takes about 13 bytes, so a colossal castle takes about 0.8 MB; the size of the land doesn't matter. When it is full, worlds that are safe in the account are no longer kept in the browser, those played longest ago first. They stay in the list and are fetched when they are played, which needs the internet. A world that isn't online yet is never left out.
- Logging out takes the worlds off that computer, after checking that they are online.

**Worlds from before accounts.** Signing up keeps everything in that browser: worlds, links and friends. Logging in to an account that was made elsewhere adds the worlds of that browser to it as copies. Links to those have to be made again.

**How it works.** `server/accounts.js` keeps names, scrypt hashes and login keys. `net/account.js` logs in and out, `net/own-worlds.js` sends and fetches worlds, `ui/account-screen.js` is the login page. Signing up puts the name on the account id that the browser had already, so nothing that contains the id changes. The key the id was made from stops working then. Whole worlds are under `own/<account>/`, which only that account can read, and the server takes a save only from whoever has the newest version.

**Guesses the owner has not confirmed.** The user name is also the name in the game. Worlds of a browser are added when somebody logs in there, without asking.

**Limits.**

- A forgotten password can't be recovered or changed yet.
- 40 tries to log in or sign up in ten minutes and 10 new accounts in ten minutes from one internet address, and 50 wrong passwords for one name.
- 60 MB of worlds for each player and 4 GB for all together. When it is full the world stays in the browser and the game says so.
- Closing the page without leaving the world can keep the last half minute on that computer until the game is opened there again.
- Names are not checked for bad words.

**Tests.** `npm run test:accounts`: one player on two computers, a friend and a stranger, on a real copy of the server. `npm run test:full`: more worlds than fit in a browser.
