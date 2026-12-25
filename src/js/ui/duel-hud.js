/*
 * The two health bars of a battle with a teacher.
 *
 * What: shows both sides' battle health, and what the teacher is getting ready to do.
 * How: updateDuelHud() runs every frame and reads E.duel (player/duel.js). The panel is hidden without a battle.
 * Exports: updateDuelHud.
 */
import { $ } from '../core/utils.js';
import { E } from '../core/state.js';

const percent = (part, whole) => Math.max(0, Math.min(100, (part / whole) * 100)) + '%';

export function updateDuelHud() {
  const { duel } = E;
  const panel = $('duel');
  panel.hidden = !duel;
  if (!duel) {
    return;
  }
  const { foe, entry, attack, countdown } = duel;
  const doing = countdown > 0 ? 'Get ready' : foe.st.stun > 0 ? 'Stunned!' : attack ? attack.name + '!' : '';
  const [me, them] = panel.querySelectorAll('i');
  me.style.width = percent(duel.hp, 20);
  them.style.width = percent(foe.hp, foe.max);
  const texts = [entry.who, doing];
  [panel.querySelector('.who'), panel.querySelector('.now')].forEach((node, i) => {
    if (node.textContent !== texts[i]) {
      node.textContent = texts[i];
    }
  });
}
