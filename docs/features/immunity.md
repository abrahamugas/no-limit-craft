# Immune to your domain

**What it does.** Look at a player and press K, anywhere, up to 64 blocks away. Your next Frost Realm, plant domain or Gloom Domain leaves them alone. Press K on them again to take it back, also while they are inside: then the domain catches them at once. On a touch screen it is the button Immune on or off at the top left.

- You need the power of a domain (Snowcrown, Thornbloom or Gloomroot). A domain doesn't have to be open.
- An immune player isn't caught, slowed, drained or turned into a servant. Golems and plants of the domain don't go after them, and what you tell its ice or moss to do skips them. They walk in and out.
- Both players read when it begins, ends or is used up.

**For one domain.** It is used up when a domain closes in which they were. They can go in and out of that one as often as they like. Whoever never went in keeps it for the next.

**K and other things.** A card on the screen (kill or spare, a contract) gets the K first. Whoever waits at your portal is let into [your own dimension](private-dimension.md) instead.

**Limits.** Your other moves still hit them, such as C of Gloomroot, and your private space still keeps them out. Their own abilities don't work in your domain. It is forgotten when the world closes.

**How it works.** The host keeps the list in `world/immunity.js`, and `realm.immune` goes to everybody with the open domains. `isSpared()` is asked wherever a domain does something to a player. The key is in `player/immunity.js`.

**Guesses, easy to change.** 64 blocks (`REACH` in `player/immunity.js`), all three domains, and used up when the domain closes.

**Tests.** `npm run test:immune`.
