/*
 * The settings controls.
 *
 * What: graphics mode, the world rules, sound and mouse look speed.
 * How: buildSettings() returns a list of elements; the start menu's Settings tab and the pause screen
 *   both insert it. Toggles flip a field of G.set and save at once.
 * Exports: buildSettings.
 * Careful: the world rules (creatures fight back, night monsters, Tickler roams, Tickler invincible,
 *   pink castles)
 *   are disabled for clients and for anyone in a game who is neither operator or above nor the
 *   world's creator. Settings are global to the browser, not per world.
 */
import { el } from '../core/utils.js';
import { RANK } from '../core/constants.js';
import { G, S, NET, saveSettings } from '../core/state.js';
import { setGraphics } from '../world/graphics.js';
import { reloadCastles } from '../session.js';

function toggle(settingKey, label, onChange) {
  const settings = G.set;
  const caption = () => `${label}: ${settings[settingKey] ? 'on' : 'off'}`;
  return el('button', {
    textContent: caption(),
    'aria-pressed': settings[settingKey],
    onclick(event) {
      settings[settingKey] = !settings[settingKey];
      event.target.textContent = caption();
      event.target.setAttribute('aria-pressed', settings[settingKey]);
      saveSettings();
      onChange?.();
    },
  });
}

export function buildSettings() {
  const graphicsRow = el(
    'div',
    { className: 'row' },
    ...['Pixelated', 'Realistic'].map((label, mode) =>
      el('button', {
        textContent: label,
        'aria-pressed': S.gfx === mode,
        onclick() {
          setGraphics(mode);
          [...graphicsRow.children].forEach((button, index) =>
            button.setAttribute('aria-pressed', index === mode),
          );
        },
      }),
    ),
  );
  const worldRules = [
    toggle('mobsBite', 'Creatures fight back'),
    toggle('nightMobs', 'Monsters come at night'),
    toggle('tickRoam', 'The Tickler moves around'),
    toggle('tickSafe', 'The Tickler is invincible'),
    toggle('castles', 'Pink castles', reloadCastles),
  ];
  if (NET.client || (G.on && RANK[G.role] < 2 && !G.owner)) {
    worldRules.forEach((button) => {
      button.disabled = true;
    });
  }
  const lookSpeed = el(
    'label',
    { style: 'grid-auto-flow:column;align-items:center;gap:8px' },
    'Look speed',
    el('input', {
      id: 'sens',
      type: 'range',
      min: 0.3,
      max: 2.5,
      step: 0.1,
      value: G.set.sens,
      oninput(event) {
        G.set.sens = +event.target.value;
        saveSettings();
      },
    }),
  );
  return [
    el('div', { textContent: 'Graphics' }),
    graphicsRow,
    el('div', { textContent: 'World rules' }),
    el('div', { className: 'row' }, ...worldRules),
    el('div', { textContent: 'Sound and mouse' }),
    el('div', { className: 'row' }, toggle('sound', 'Sound'), lookSpeed),
  ];
}
