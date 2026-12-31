# Dropping things

**What it does.** Press N and one of what you hold falls to the ground about two blocks in front of you, or at your feet if there is a wall. Whoever walks over it gets it, also a friend. On a touch screen it is the Drop button next to View.

- **One at a time.** Holding N still drops one. Press again for the next.
- **Anything you can hold:** blocks, weapons, tools, suits and eggs, also invented ones. They keep what they can do. Dropping the suit you wear takes it off.
- **Creative mode:** what never runs out there doesn't get less when you drop it. Things that can only be found are counted, as with [chests](chests.md).
- **Getting it back:** whoever dropped something can pick it up again after a second and a half, once they have stepped away from it. Otherwise it would jump straight back.
- **It stays** until somebody takes it, also when the world is saved and opened again. It falls when the block under it goes, and comes up when one is put on it.

**Who can.** Everybody but visitors and spectators. Not while you are a gold statue, a servant of the moss, inside the ground, or a suit or weapon that somebody has. A living weapon of [Mimic](mimic.md) can't be dropped: L is for that.

**Limits.** At most 300 things lie in one dimension. After that nothing can be dropped until some are picked up.

**The key.** N used to refuse a teleport contract and to spare whoever your armor trapped. That is 0 now. K still signs and kills.

**How it works.** `player/dropping.js` finds the place and picks things up. `entities/dropped-items.js` has what lies there, draws it and lets it fall. The host hands it out with the same messages as chests (`net/chest-messages.js`), so that one that gets lost or arrives twice neither copies nor loses anything. A saved place has them in `drops`, and worlds from before have none.
