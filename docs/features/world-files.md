# Worlds as files

**What it does.** "..." beside a world, then "Save to file", downloads it. New world, "Open a world file" adds it to the worlds of that browser. That is how a world moves between the Claude page and the game's own address, or to another computer, and it is a backup: clearing the browser's data deletes worlds that are not in [an account](accounts.md).

**What comes along.** Every block, creature, chest, the backpack, powers, and which things belong to whom. Your own moss and powers belong to you in the new place too.

**What doesn't.** Invitations, links, removed players and the online copy. The opened world is a new world, so opening a file twice gives two, and the two don't follow each other's changes.

**How it works.** `ui/world-file.js`. The file is JSON: `{ game: 'no-limit-craft world', version: 1, player, world }`, where `player` is the browser's own player number, which is exchanged on opening. On the Claude page it needs the page's `downloads` capability.

**Limits.** Files up to 120 MB. A file is not checked for cheating: whoever changes it changes their own world.

**Tests.** `npm run test:files`.
