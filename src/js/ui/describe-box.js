/*
 * The box for describing a build, after the punch that says where it goes.
 *
 * What: type how you want it ("blue, 4 floors, a chest room") or tap ideas, and Enter builds it. Without a word it gets
 *   built the usual way. A line under the text says what the game understood.
 * How: openDescribeBox({ name, words, understand, onBuild, onDrop }). understand(words) returns { about, notes }.
 * Exports: openDescribeBox.
 * Careful: everything offered as a button has to work without Claude, see commands/castle-words.js.
 */
import { el } from '../core/utils.js';
import { backButton, closeModal, showModal } from './modal.js';

const MOST_LETTERS = 300;
const ROOM_IDEAS = ['chest room', 'throne room', 'bedroom', 'library', 'kitchen', 'dungeon', 'pool room'];
const LOOK_IDEAS = ['4 floors', 'blue roof', 'white marble walls', 'gold towers', 'moat', 'giant'];
const IDEAS = ['blue', 'gold', '3 chests', 'big', 'giant'];

export function openDescribeBox({ name, words = '', hasRooms, understand, onBuild, onDrop }) {
  const ask = 'Describe how you want it';
  const input = el('textarea', {
    id: 'describe',
    maxLength: MOST_LETTERS,
    rows: 3,
    placeholder: hasRooms
      ? 'Like: dark blue walls, a gold roof, 4 floors and a chest room on the second floor'
      : 'Like: blue, with 3 chests',
    'aria-label': ask,
    autocomplete: 'off',
    style: 'width:100%;box-sizing:border-box;resize:vertical;font:inherit',
  });
  input.value = words;
  const understood = el('p', { id: 'understood', style: 'margin:0' });
  understood.setAttribute('aria-live', 'polite');
  const refresh = () => {
    const { about, notes } = understand(input.value);
    understood.textContent = [about, ...notes].filter(Boolean).join(' ');
  };
  input.addEventListener('input', refresh);
  const build = () => {
    closeModal();
    onBuild(input.value.trim());
  };
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      build();
    }
  });
  const add = (idea) => {
    input.value = input.value.trim() ? `${input.value.trim().replace(/,$/, '')}, ${idea}` : idea;
    refresh();
  };
  const ideas = (list) =>
    el(
      'div',
      { className: 'row small' },
      ...list.map((idea) => el('button', { type: 'button', textContent: idea, onclick: () => add(idea) })),
    );
  showModal(
    el('div', { className: 'row' }, el('h2', { textContent: `How do you want it?` }), backButton()),
    el('p', {
      style: 'margin:0',
      textContent: `${name}: say how you want it, or build it as it is. Chests start empty, and you can put your things in.`,
    }),
    input,
    understood,
    ...(hasRooms ? [ideas(ROOM_IDEAS), ideas(LOOK_IDEAS)] : [ideas(IDEAS)]),
    el(
      'div',
      { className: 'row' },
      el('button', {
        type: 'button',
        className: 'go',
        id: 'build-it',
        textContent: 'Build it',
        onclick: build,
      }),
      el('button', {
        type: 'button',
        textContent: 'Throw it away',
        onclick() {
          closeModal();
          onDrop();
        },
      }),
    ),
  );
  refresh();
  input.focus();
}
