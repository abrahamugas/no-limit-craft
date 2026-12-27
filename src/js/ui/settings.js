/*
 * The settings controls.
 *
 * What: graphics mode, render scale, the world rules, teleport contracts, sound and mouse look speed.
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
import { MIN_RENDER_SCALE, setRenderScale } from '../core/renderer.js';
import { CONTRACT_RULES, contractRule, setContractRule } from '../player/contracts.js';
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

/** Slider for how much of the full resolution is drawn. Takes effect while it is being dragged. */
function renderScaleSlider() {
  const percent = Math.round(G.set.renderScale * 100);
  const amount = el('output', { textContent: `${percent}%`, style: 'min-width:3em' });
  return el(
    'label',
    { style: 'grid-auto-flow:column;justify-content:start;align-items:center;gap:8px' },
    'Render scale',
    el('input', {
      className: 'render-scale',
      type: 'range',
      min: MIN_RENDER_SCALE * 100,
      max: 100,
      step: 5,
      value: percent,
      oninput(event) {
        G.set.renderScale = event.target.value / 100;
        amount.textContent = `${event.target.value}%`;
        setRenderScale(G.set.renderScale);
        saveSettings();
      },
    }),
    amount,
  );
}

/** Whether somebody with Singularity may teleport you. Yours to choose, whatever your rank. */
function contractChoice() {
  const says = el('p', { style: 'margin:0' });
  const buttons = Object.entries(CONTRACT_RULES).map(([rule, { label }]) =>
    el('button', {
      textContent: label,
      onclick() {
        setContractRule(rule);
        update();
      },
    }),
  );
  const update = () => {
    Object.keys(CONTRACT_RULES).forEach((rule, index) =>
      buttons[index].setAttribute('aria-pressed', rule === contractRule()),
    );
    says.textContent = `${CONTRACT_RULES[contractRule()].says} The headmaster always has a contract with whoever has Singularity.`;
  };
  update();
  return [
    el('div', { textContent: 'Teleport contracts' }),
    el('div', { className: 'row', id: 'contract-rule' }, ...buttons),
    says,
  ];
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
    renderScaleSlider(),
    el('p', {
      style: 'margin:0',
      textContent: 'Lower the render scale if the game is slow. The picture gets blurrier and runs faster.',
    }),
    el('div', { textContent: 'World rules' }),
    el('div', { className: 'row' }, ...worldRules),
    ...contractChoice(),
    el('div', { textContent: 'Sound and mouse' }),
    el('div', { className: 'row' }, toggle('sound', 'Sound'), lookSpeed),
  ];
}
