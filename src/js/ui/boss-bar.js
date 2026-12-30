/*
 * The health bar of the boss of a cave.
 *
 * What: its name and how much health it has left, while you are close to it.
 * How: updateBossBar() runs every frame. The bosses are in data/natives.js, and shareLeft() in entities/natives.js knows
 *   their health, also in a friend's game.
 * Exports: updateBossBar.
 */
import { $ } from '../core/utils.js';
import { E, G, P } from '../core/state.js';
import { nearest } from '../entities/creatures.js';
import { shareLeft } from '../entities/natives.js';

const NEAR = 40;

export function updateBossBar() {
  const panel = $('boss');
  const boss = G.on && !E.duel && nearest(P.p, E.mobs, ({ t }) => t.part === 'boss');
  const isNear = !!boss && boss.p.distanceTo(P.p) < NEAR;
  panel.hidden = !isNear;
  if (!isNear) {
    return;
  }
  const name = panel.querySelector('b');
  if (name.textContent !== boss.t.n) {
    name.textContent = boss.t.n;
  }
  panel.querySelector('i').style.width = shareLeft(boss) * 100 + '%';
}
