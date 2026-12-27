/*
 * The message log in the corner of the screen.
 *
 * What: say() shows a short line of text to the player, sayChat() what somebody wrote.
 * How: appends a div to #log and keeps at most five. A line goes after seven seconds, chat after twenty. When there
 *   are too many, the oldest line that is not chat goes first.
 * Exports: say, sayChat.
 * Careful: almost every module calls say(), so this file must stay free of game imports.
 *   On touch screens say() names buttons instead of keys (ui/touch-words.js).
 */
import { $ } from '../core/utils.js';
import { forTouch } from './touch-words.js';

const MAX_LINES = 5;

function show(line, seconds) {
  const log = $('log');
  log.append(line);
  while (log.children.length > MAX_LINES) {
    const older = [...log.children].slice(0, -1);
    (older.find((other) => !other.classList.contains('chat')) || older[0]).remove();
  }
  setTimeout(() => line.remove(), seconds * 1000);
}

export function say(text) {
  const line = document.createElement('div');
  line.textContent = forTouch(text);
  show(line, 7);
}

export function sayChat(name, text) {
  const line = document.createElement('div');
  line.className = 'chat';
  const who = document.createElement('b');
  who.textContent = name + ': ';
  line.append(who, text);
  show(line, 20);
}
