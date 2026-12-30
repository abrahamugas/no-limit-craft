# Handoff: 2026-12-30, the C trap misses nobody

## What changed

The owner said that C sometimes does nothing on a player, who just keeps walking. Causes, all reproduced in `tests/gloomroot-traps-friends.mjs`:

- The host asked the player's game first and waited up to 25 seconds for the answer. If it got lost, or came while their last trap was opening, C did nothing on them for all that time. The cage now grows at once (`snarePlayer()` in `entities/servants.js`).
- If their game missed the news about the cage, they walked on while the host thought they were held. The host now tells them again every 2 seconds while they are not in it.
- Plants, glass and creatures in between, also ones that were trapped already, blocked it. A player now comes first (`canSee()` in `player/gloomroot.js`).
- Somebody who runs is drawn a little behind where they are, so it was easy to miss them. Aiming at them is easier now.
- In a glass box of their own size there was no room for moss. The box turns into moss.

## Careful

`snare` and `snared` are only still answered for a host whose tab runs an older copy.
