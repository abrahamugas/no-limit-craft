# Handoff: 2026-12-30, abilities in domains

## What changed

- **Everybody's abilities work in every domain,** not only its maker's. This takes back the rule of 28 December that canceled them. See `docs/features/powers.md`.
- `player/canceled.js` is gone, and so are `isCanceled()`, `inOthersDomain()`, `hasWorkingPower()` (use `hasPower()`) and `isActingDemon()` (use `isDemon()`).
- `world/domain-rule.js` only keeps Singularity from teleporting.

## The owner's answers

- Everybody can use abilities in a domain, those who are caught too, to fight back or to get out. It is for all three kinds and the private dimensions.
- Singularity still can't teleport into, out of or inside a domain.

As before, a domain holds whoever is caught at its edge. They get out by breaking the heart. A Gloom Domain has none.
