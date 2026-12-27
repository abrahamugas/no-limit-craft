/*
 * Talking to a teacher, and the class board.
 *
 * What: the screen that opens when you use a teacher: their four moves with "Show me", challenges in this classroom,
 *   a battle, and a box to ask anything. The class board on every storey lists all classes and takes you there.
 * How: plain dialogs. player/teacher-answers.js finds the answers, player/move-demo.js shows a move,
 *   player/challenges.js and player/duel.js run the rest. When you own the power of the class, opening the
 *   screen also puts it on Z, X and C, so that lessons and challenges use it.
 * Exports: openTeacher, openClassBoard.
 * Careful: nothing here starts a battle except the player's own button. Answers are shown as text, never as HTML.
 */
import { el } from '../core/utils.js';
import { E, P } from '../core/state.js';
import { MAX_LEVEL, powerInfo } from '../data/powers.js';
import { CLASSES, classColors } from '../data/classes.js';
import { placeInWords } from '../entities/teachers.js';
import { activePower } from '../player/abilities.js';
import { classPlace } from '../player/challenge-places.js';
import { CHALLENGES, startChallenge } from '../player/challenges.js';
import { goToClass } from '../player/class-travel.js';
import { foeHealth, startDuel, winsAgainst } from '../player/duel.js';
import { showMove } from '../player/move-demo.js';
import { askTeacher, explainMove, movesOf, ownedIn } from '../player/teacher-answers.js';
import { say } from './log.js';
import { showModal, closeModal, backButton } from './modal.js';
import { drawPowerHud } from './power-hud.js';
import { forTouch, isTouch } from './touch-words.js';

const KEYS = ['Z', 'X', 'C', 'H'];
/** The buttons of a touch screen: the three powers and the ultimate above them. */
const BUTTONS = ['1', '2', '3', '\u2605'];
const IDEAS = ['What do my moves do?', 'How do I level up?', 'Any tips?', 'How does a battle work?'];

function moveList(teacher) {
  const moves = movesOf(teacher.entry);
  if (!moves.length) {
    return el('p', {
      style: 'margin:0',
      textContent:
        'Type a word of your own at the front desk on the ground floor. Then I can show you the four moves it gives you.',
    });
  }
  return el(
    'div',
    { className: 'lesson' },
    ...moves.map((move, slot) =>
      el(
        'div',
        {},
        el('b', { textContent: (isTouch() ? BUTTONS : KEYS)[slot] }),
        el(
          'span',
          {},
          el('strong', { textContent: move.n + ':' }),
          ` ${explainMove(move)}${move.big ? ` (level ${MAX_LEVEL})` : ''}`,
        ),
        el('button', {
          textContent: 'Show me',
          onclick() {
            closeModal();
            showMove(teacher, move);
          },
        }),
      ),
    ),
  );
}

function challengeButtons({ entry, spot }) {
  return el(
    'div',
    { className: 'row small' },
    ...Object.entries(CHALLENGES).map(([key, { n, note }]) =>
      el('button', {
        textContent: n,
        title: note,
        onclick() {
          closeModal();
          say(startChallenge(key, classPlace(spot, entry.who)));
        },
      }),
    ),
  );
}

function battleRow(teacher) {
  const { entry } = teacher;
  const owned = activePower();
  const wins = winsAgainst(entry);
  const record = wins ? ` You have won ${wins} ${wins === 1 ? 'time' : 'times'}.` : '';
  const note = owned
    ? `Win and the power you use most goes up a level. ${powerInfo(owned).n} is ready. ${entry.who} has ${foeHealth(entry, owned.level)} health.${record}`
    : 'You need a power first. Choose one at the front desk.';
  return el(
    'div',
    { className: 'row' },
    el('button', {
      className: 'go',
      id: 'askduel',
      textContent: 'Ask for a battle',
      disabled: !owned,
      onclick() {
        closeModal();
        say(startDuel(teacher));
      },
    }),
    el('small', { style: 'flex:1 1 240px', textContent: note }),
  );
}

function questionBox({ entry }) {
  const talk = [];
  const log = el('div', { className: 'talk', role: 'log' });
  const input = el('input', {
    id: 'ask',
    maxLength: 300,
    placeholder: `Ask ${entry.who} anything`,
    'aria-label': `Ask ${entry.who} anything`,
    autocomplete: 'off',
    style: 'flex:1 1 240px',
  });
  const send = el('button', { className: 'go', textContent: 'Ask' });
  const line = (who, text, mine) => {
    const row = el('p', { className: mine ? 'me' : '' }, el('b', { textContent: who + ': ' }), text);
    log.append(row);
    log.scrollTop = log.scrollHeight;
    return row;
  };
  const ask = async (text) => {
    if (!text.trim() || send.disabled) {
      return;
    }
    send.disabled = true;
    input.value = '';
    line('You', text.trim(), true);
    const waiting = line(entry.who, '\u2026');
    const answer = await askTeacher(entry, text, talk);
    talk.push({ who: 'player', text: text.trim().slice(0, 300) }, { who: 'you', text: answer });
    waiting.lastChild.textContent = forTouch(answer);
    log.scrollTop = log.scrollHeight;
    send.disabled = false;
    if (input.isConnected) {
      input.focus();
    }
  };
  return [
    log,
    el(
      'form',
      {
        className: 'row',
        onsubmit(event) {
          event.preventDefault();
          ask(input.value);
        },
      },
      input,
      send,
    ),
    el(
      'div',
      { className: 'row small' },
      ...IDEAS.map((idea) => el('button', { textContent: idea, onclick: () => ask(idea) })),
    ),
  ];
}

export function openTeacher(teacher) {
  if (E.duel) {
    say(`${teacher.entry.who}: No talking now, we are battling!`);
    return;
  }
  const { entry } = teacher;
  const owned = ownedIn(entry);
  if (owned && activePower() !== owned) {
    P.active = P.powers.indexOf(owned);
    drawPowerHud();
  }
  const [color] = classColors(entry);
  showModal(
    el(
      'div',
      { className: 'row teacher', style: `--power:${color}` },
      el('h2', { textContent: entry.who }),
      el('small', { textContent: entry.n }),
      backButton(),
    ),
    el('p', { style: 'margin:0', textContent: entry.hello }),
    el('h3', { textContent: 'Moves' }),
    moveList(teacher),
    el('h3', { textContent: 'Challenges, each worth a level' }),
    challengeButtons(teacher),
    el('h3', { textContent: 'Battle' }),
    battleRow(teacher),
    el('h3', { textContent: 'Questions' }),
    ...questionBox(teacher),
  );
}

export function openClassBoard() {
  showModal(
    el('div', { className: 'row' }, el('h2', { textContent: 'Classes' }), backButton()),
    el('p', { style: 'margin:0', textContent: 'Pick a class to go there.' }),
    el(
      'div',
      { id: 'pcs' },
      ...CLASSES.map((entry, index) =>
        el(
          'button',
          {
            className: 'pc',
            style: `--power:${classColors(entry)[0]}`,
            onclick() {
              closeModal();
              say(goToClass(entry));
            },
          },
          el('b', { textContent: entry.n }),
          el('small', { textContent: `${entry.who}, ${placeInWords(index)}` }),
        ),
      ),
    ),
  );
}
