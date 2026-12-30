/*
 * The box for typing what to build in snow (Snowcrown, Z) or grow out of plants (plant power, X) or make out of the
 * ground (alchemy, Z).
 *
 * What: type anything and choose how big, look at the picture of it in the world, and punch to build it. While one
 *   waits, the box has its words and size again, to change them or to throw it away.
 * How: a plain dialog. planSnow() in player/snow-building.js finds a design for the words. A few ideas are
 *   offered as buttons.
 * Exports: openSnowBox.
 * Careful: keep the ideas working without Claude, because the copy on a player's own computer has none.
 */
import { el } from '../core/utils.js';
import { canAskForSnow } from '../commands/snow-ai.js';
import { dropDesign, planSnow, waitingDesign } from '../player/snow-building.js';
import { sizePicker } from './size-picker.js';
import { showModal, closeModal, backButton } from './modal.js';

const IDEAS = [
  'castle',
  'igloo',
  'throne',
  'slide',
  'crown',
  'snowman',
  'fountain',
  'dragon',
  'tree',
  'ship',
];

const PLANT_IDEAS = [
  'flower',
  'tree house',
  'hedge maze',
  'mushroom',
  'fly trap',
  'castle',
  'throne',
  'slide',
  'dragon',
  'bridge',
];
const GROUND_IDEAS = [
  'bridge',
  'tower',
  'castle',
  'throne',
  'dragon',
  'slide',
  'ship',
  'sword',
  'bow',
  'suit',
];
const TEXTS = {
  snow: { title: 'Build it in snow', ask: 'What should the snow become?', letters: 'snow', ideas: IDEAS },
  plants: { title: 'Grow it out of plants', ask: 'What should grow?', letters: 'leaf', ideas: PLANT_IDEAS },
  alchemy: {
    title: 'Make it out of the ground',
    ask: 'What should the ground become?',
    letters: 'stone',
    ideas: GROUND_IDEAS,
    more: ' It is made of the ground around it. A sword, bow, axe or suit is a real one, for your bag.',
  },
};

/** matter is 'snow', 'plants' or 'alchemy'. */
export function openSnowBox(matter = 'snow', typed = '') {
  const { title, ask, letters, ideas, more = '' } = TEXTS[matter];
  const input = el('input', {
    id: 'snow',
    maxLength: 80,
    placeholder: ask,
    'aria-label': ask,
    autocomplete: 'off',
    style: 'flex:1 1 260px',
  });
  const waiting = waitingDesign(matter);
  input.value = typed || waiting?.words || '';
  const size = sizePicker(input, 'How big?', waiting?.scale, (words) => openSnowBox(matter, words));
  const choose = (text) => {
    if (text.trim()) {
      closeModal();
      planSnow(text, matter, size.scale());
    }
  };
  showModal(
    el('div', { className: 'row' }, el('h2', { textContent: title }), backButton()),
    el('p', {
      style: 'margin:0',
      textContent:
        (canAskForSnow()
          ? 'Type anything you can think of. You see it first, and if you like it, punch to build it.'
          : `Type one of these, any creature in the game, or something else for a best try. To write something in ${letters} letters, put \u201cwords\u201d at the end, like: hello words. You see it first, and if you like it, punch to build it.`) +
        more,
    }),
    el(
      'form',
      {
        className: 'row',
        onsubmit(event) {
          event.preventDefault();
          choose(input.value);
        },
      },
      input,
      el('button', { className: 'go', textContent: 'Make it' }),
      ...(waiting
        ? [
            el('button', {
              type: 'button',
              textContent: 'Throw it away',
              onclick() {
                closeModal();
                dropDesign();
              },
            }),
          ]
        : []),
    ),
    size.row,
    el(
      'div',
      { className: 'row small' },
      ...ideas.map((idea) => el('button', { textContent: idea, onclick: () => choose(idea) })),
    ),
  );
  input.focus();
  input.select();
}
