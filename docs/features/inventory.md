# Inventory and hotbar

**What it does.** The nine slots at the bottom of the screen are your hotbar, and the bright one is what you hold. The inventory (E, then click the chest) shows the same nine slots at its bottom, and above them everything that isn't in the hotbar.

- **Moving:** click a thing to pick it up, then click where it goes. If something is there already, the two swap. "Put it here" is a free spot in the inventory.
- **Straight across:** Shift-click. To the hotbar it takes the first empty slot, or the one you hold if all are full.
- **Choosing what you hold:** 1 to 9, also while the inventory is open. While you carry something they put it in that slot.
- **Gathering:** blocks you break go to an empty hotbar slot first, and to the inventory when there is none. They never push out what you hold.
- **Creative and spectator mode:** the catalogue works the same way. A click anywhere in it takes back what you picked up from the hotbar.
- **Touch screens:** tap instead of click.

**Nothing gets lost.** A thing only moves when you put it down, so closing the screen half way changes nothing. A whole pile moves at once.

**How it works.** `P.inv` has every amount, `P.bar` only names what is in the nine slots, and the inventory shows what is in `P.inv` but not in `P.bar`. Worlds are saved as before. `player/inventory.js` moves things, `ui/inventory-screen.js` is the screen.
