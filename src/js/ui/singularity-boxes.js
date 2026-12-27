/*
 * The three boxes of Singularity.
 *
 * What: Z, the Potion Table: type a potion and who gets it (somebody else has to be near). X, the Marked Teleporter: mark the spot where you stand
 *   under a name, or send somebody to one of your spots. H, Demon: type who becomes one, and end those there are.
 * How: plain dialogs like ui/shape-box.js. Every name can also be tapped. The words are read by lookUpPotion(),
 *   findPlayer() and findMark(), and the doing is in player/singularity.js. A problem is written in the box, which
 *   stays open.
 * Exports: openPotionBox, openMarkBox, openDemonBox.
 * Careful: a potion that Claude has to look up takes a moment, and the box may be closed by then. "Who" left empty
 *   means yourself for a potion and a spot, but not for a Demon: that move waits half a minute, so a slip costs more.
 */
import { el } from '../core/utils.js';
import { P } from '../core/state.js';
import { nickname } from '../net/link.js';
import { POTION_IDEAS } from '../data/potions.js';
import { demonList, endDemon } from '../player/demon.js';
import { POTION_SECONDS } from '../player/effects.js';
import { lookUpPotion } from '../player/potion-lookup.js';
import {
  BREW_REACH,
  addMark,
  brew,
  findMark,
  findPlayer,
  makeDemon,
  marksHere,
  playersHere,
  removeMark,
  sendTo,
  tooFar,
} from '../player/singularity.js';
import { say } from './log.js';
import { showModal, closeModal, backButton } from './modal.js';

const field = (id, placeholder, value = '') =>
  el('input', {
    id,
    value,
    placeholder,
    'aria-label': placeholder,
    maxLength: 60,
    autocomplete: 'off',
    style: 'flex:1 1 220px',
  });

const heading = (textContent) => el('div', { className: 'row' }, el('h2', { textContent }), backButton());
const note = (textContent) => el('p', { style: 'margin:0', textContent });
const problemLine = () => el('p', { role: 'status', hidden: true, style: 'margin:0' });
const show = (line, text) => {
  line.textContent = text;
  line.hidden = !text;
};

const form = (submit, ...content) =>
  el(
    'form',
    {
      className: 'row',
      onsubmit(event) {
        event.preventDefault();
        submit();
      },
    },
    ...content,
  );

const choices = (names, choose) =>
  el(
    'div',
    { className: 'row small' },
    ...names.map((name) => el('button', { type: 'button', textContent: name, onclick: () => choose(name) })),
  );

const playerNames = () => [
  'me',
  ...playersHere()
    .slice(1)
    .map(({ name }) => name),
];

/** The player that was typed, or null with the reason in `line`. */
function readPlayer(input, line) {
  const player = findPlayer(input.value);
  if (!player) {
    const others = playersHere().slice(1);
    show(
      line,
      `There is no \u201c${input.value.trim()}\u201d here. ${others.length ? `Here are: ${[nickname(), ...others.map(({ name }) => name)].join(', ')}.` : 'You are the only one in this world.'}`,
    );
    input.focus();
  }
  return player;
}

export function openPotionBox() {
  const what = field('potion', 'Which potion?');
  const who = field('potion-who', 'Who gets it? (empty: you)');
  const line = problemLine();
  const make = el('button', { className: 'go', textContent: 'Brew it' });
  const submit = async () => {
    const player = readPlayer(who, line);
    if (!player || make.disabled) {
      return;
    }
    if (tooFar(player)) {
      show(line, `${player.name} is too far away. Get within ${BREW_REACH} blocks of them first.`);
      return;
    }
    make.disabled = true;
    show(line, 'Mixing\u2026');
    const { potion, message } = await lookUpPotion(what.value);
    make.disabled = false;
    if (!what.isConnected) {
      return;
    }
    if (!potion) {
      show(line, message);
      what.focus();
      return;
    }
    closeModal();
    brew(potion, player);
  };
  const pick = (input) => (text) => {
    input.value = text;
    (what.value ? make : what).focus();
  };
  showModal(
    heading('Potion Table'),
    note(
      `Type any potion, good or bad. It works for ${POTION_SECONDS} seconds. Yours you drink at once. Somebody else has to be within ${BREW_REACH} blocks, and then you touch or punch them.`,
    ),
    form(submit, what, who, make),
    line,
    choices(POTION_IDEAS, pick(what)),
    note('For:'),
    choices(playerNames(), pick(who)),
  );
  what.focus();
}

export function openMarkBox() {
  // Where you stood when you pressed X. With friends the world goes on behind the box.
  const spot = P.p.clone();
  const marks = marksHere();
  const name = field('mark-name', 'A name for this spot');
  const who = field('mark-who', 'Who? (empty: you)');
  const where = field('mark-where', 'To which spot?', marks.at(-1)?.n);
  const line = problemLine();
  const markIt = () => {
    closeModal();
    say(addMark(name.value, spot));
  };
  const send = () => {
    const player = readPlayer(who, line);
    const mark = player && findMark(where.value);
    if (mark) {
      closeModal();
      sendTo(mark, player);
    } else if (player) {
      show(line, `You have no spot called \u201c${where.value.trim()}\u201d.`);
      where.focus();
    }
  };
  const forget = (text) => {
    removeMark(findMark(text));
    openMarkBox();
  };
  const sending = marks.length
    ? [
        note(
          'Send somebody. It works wherever they are, once they sign the contract. Between the headmaster and whoever has Singularity there always is one:',
        ),
        form(send, who, where, el('button', { className: 'go', textContent: 'Send' })),
        line,
        choices(playerNames(), (text) => {
          who.value = text;
          where.focus();
        }),
        note('Your spots:'),
        choices(
          marks.map(({ n }) => n),
          (text) => {
            where.value = text;
            send();
          },
        ),
        note('Forget one:'),
        choices(
          marks.map(({ n }) => n),
          forget,
        ),
      ]
    : [];
  showModal(
    heading('Marked Teleporter'),
    note('Mark the spot where you stand:'),
    form(markIt, name, el('button', { className: 'go', textContent: 'Mark it' })),
    ...sending,
  );
  (marks.length ? who : name).focus();
}

export function openDemonBox() {
  const who = field('demon-who', 'Who becomes a Demon?');
  const line = problemLine();
  const choose = () => {
    if (!who.value.trim()) {
      show(line, 'Type a name first, or \u201cme\u201d.');
      who.focus();
      return;
    }
    const player = readPlayer(who, line);
    if (player && demonList().some(([uid]) => uid === player.uid)) {
      show(line, `${player.name} is a Demon already.`);
    } else if (player) {
      closeModal();
      makeDemon(player);
    }
  };
  const demons = demonList();
  showModal(
    heading('Demon'),
    note(
      'They get every good effect for ten minutes, or until they are knocked out. Whoever they hit gets every bad one, and you are not safe from them either.',
    ),
    form(choose, who, el('button', { className: 'go', textContent: 'Make a Demon' })),
    line,
    choices(playerNames(), (text) => {
      who.value = text;
      choose();
    }),
    ...(demons.length
      ? [
          note('End it for:'),
          el(
            'div',
            { className: 'row small' },
            ...demons.map(([uid, name]) =>
              el('button', {
                type: 'button',
                textContent: name || 'somebody',
                onclick() {
                  closeModal();
                  endDemon(uid);
                },
              }),
            ),
          ),
        ]
      : []),
  );
  who.focus();
}
