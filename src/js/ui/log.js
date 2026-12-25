/*
 * The message log in the corner of the screen.
 *
 * What: say() shows a short line of text to the player.
 * How: appends a div to #log, keeps at most five, and removes each after seven seconds.
 * Exports: say.
 * Careful: almost every module calls say(), so this file must stay free of game imports.
 */
import { $ } from '../core/utils.js';

export function say(text) {
  const line = document.createElement('div');
  line.textContent = text;
  $('log').append(line);
  while ($('log').children.length > 5) {
    $('log').firstChild.remove();
  }
  setTimeout(() => line.remove(), 7000);
}
