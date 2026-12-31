/*
 * The same hints for players without a keyboard.
 *
 * What: "Press L", "right-click it" and the like, said with the buttons that a touch screen shows.
 * How: forTouch() swaps the names of keys for those of the buttons in ui/touch-controls.js. It changes nothing while
 *   the page is in its keyboard layout. say() (ui/log.js) and showModal() (ui/modal.js) send everything through it,
 *   so a message only has to be written once, for the keyboard.
 * Exports: isTouch, moveKey, forTouch, forTouchHelp, translateForTouch.
 * Careful: this file must stay free of game imports, because ui/log.js uses it. What players write to each other
 *   never goes through it. A message that names a key in a new way needs a line here.
 */
export const isTouch = () => document.body.classList.contains('touch');

const MOVES = { Z: 'power 1', X: 'power 2', C: 'power 3', H: 'the ultimate' };

/** What a player presses for a move: its key, or the name of its button. */
export const moveKey = (slot) => (isTouch() ? MOVES['ZXCH'[slot]] : 'ZXCH'[slot]);

/** [what to look for, what to say instead]. The first letter keeps its size. The order matters. */
const WORDS = [
  [/press \/ or Enter to type a command/gi, 'tap Command to type a command'],
  [/\bE for (your things|items)/g, 'Items for your things'],
  [/\bM for the menu/g, 'Menu for more'],
  [/press \/ or Enter, then type/gi, 'tap Command, then type'],
  [/use Z, X and C\b/gi, 'use the power buttons'],
  [/on Z, X and C\b/gi, 'on the power buttons'],
  [/\bZ, X or C loads/g, 'A power button loads'],
  [/huge move on H\b/g, 'ultimate'],
  [/power \(Z, X, C\)/g, 'power buttons'],
  [/\b(ride it with|keep holding) X\b/gi, (all, start) => `${start.toLowerCase()} power 2`],
  [/, H does something/g, ', the ultimate does something'],
  [/press M to make/gi, 'tap Copy to make'],
  [/press O to (let|make)/gi, (all, verb) => `tap Private space to ${verb}`],
  [/press O to give/gi, 'tap Give an effect to give'],
  [/press O (?=again|without)/gi, 'tap Private space '],
  [/and press O\b/gi, 'and tap Private space'],
  [/\bO again$/gm, 'tap Private space'],
  [/: O at one corner/g, ': tap Private space at one corner'],
  [/\bO: give an effect/g, ''],
  [/\bT: (?:take|give back) control/g, ''],
  [
    /press T to give (them )?control(?: back)?/gi,
    (all, them) => `tap Give control to ${them ? 'let them move' : 'let them move again'}`,
  ],
  [/,? and T again to take it back/g, ', and Take control to move them again'],
  [/press T to take control back/gi, 'tap Take control to move them again'],
  [/press L in the/gi, 'tap Take off in the'],
  [/press L to let go/gi, 'tap Let go to let go'],
  [/press L\b/gi, 'tap Take off'],
  [/press M\b/gi, 'tap Menu'],
  [/press G to use the power/gi, 'tap Suit power to use it'],
  [/press F to fly/gi, 'tap Fly to fly'],
  [/press B\b/gi, 'tap the name of your power'],
  [/press I\b/gi, 'tap Find'],
  [/press K on them again/gi, 'look at them and tap Immune on or off'],
  [/press K\b/gi, 'tap Let in'],
  [/press U to mute yourself/gi, 'tap Mute to mute yourself'],
  [/\bhold Shift\b/gi, 'hold Sink'],
  [/press Shift again/gi, 'tap Come out'],
  [/press Q again to be yourself/gi, 'tap Be yourself again to change back'],
  [/, then press Q\b/gi, ', then try again'],
  [/press Q in it to turn/gi, 'use the button at the top left to turn'],
  [/press J again/gi, 'tap End slow time'],
  [
    /\b(press|hold) ([ZXCH])\b/gi,
    (all, verb, key) => `${/hold/i.test(verb) ? 'hold' : 'tap'} ${MOVES[key.toUpperCase()]}`,
  ],
  [/\bP: tell the moss what to do\. H: close it\./g, 'The ultimate closes it.'],
  [/\b[PJ]: tell the (moss|plants|ice) what to do\.\n?/g, ''],
  [/\bW flies where you look/g, 'the up arrow flies where you look'],
  [/\bX lets it go/g, 'power 2 lets it go'],
  [/\bH brings you back/g, 'the ultimate brings you back'],
  [/space goes up, shift goes down/gi, 'the Up and Down buttons steer'],
  [/keep the key down/gi, 'keep your finger down'],
  [/left[- ]clicking/gi, 'tapping Hit'],
  [/left[- ]click(?: or Q)?/gi, 'Hit'],
  [/throw it with a right click/gi, 'throw it with Use'],
  [/right click throws/gi, 'Use throws'],
  [/right[- ]click(?= sends| tornado)/gi, 'Use'],
  [/right[- ]click(?= (?:it|the|a|an|one)\b)/gi, 'tap Use on'],
  [/right[- ]click/gi, 'tap Use'],
  [/\bpunch the\b/gi, 'tap Hit on the'],
  [/\bpunch another\b/gi, 'tap Hit on another'],
  [/\bLook at one and punch\./g, 'Look at one and tap Hit.'],
  [/\bpunch to build it/gi, 'tap Hit to build it'],
  [/, then punch\./gi, ', then tap Hit.'],
  [/hold the mouse on/gi, 'hold Hit on'],
  [/ \((K|0)\)$/g, ''],
  [/click the chest/gi, 'tap the chest'],
];

/** Only in the help screen. */
const HELP_WORDS = [
  [/\bK signs, 0 refuses/g, 'tap Sign or Refuse on the card'],
  [/\bJ tells its ice what to do/g, 'Tell the ice at the top left commands it'],
  [/\bP tells the moss what to do/g, 'Tell the moss at the top left commands it'],
  [/\bP tells the plants what to do/g, 'Tell the plants at the top left commands them'],
  [/\bO at one corner and O again/g, 'Private space, at the top left, at one corner and again'],
  [/\b1 to 9 puts/g, 'another item slot puts'],
  [/\b[ZXCH]\b/g, (key) => MOVES[key]],
];

function swap(text, words) {
  let result = text;
  for (const [key, button] of words) {
    result = result.replace(key, (...found) => {
      const said = typeof button === 'function' ? button(...found) : button;
      return said && /^[A-Z]/.test(found[0]) ? said[0].toUpperCase() + said.slice(1) : said;
    });
  }
  return result;
}

export const forTouch = (text) => (isTouch() ? swap(String(text), WORDS) : text);

/** For the help screen, which names the moves of a power by their letter alone. */
export const forTouchHelp = (text) => (isTouch() ? swap(swap(text, WORDS), HELP_WORDS) : text);

/** Every text inside these elements. */
export function translateForTouch(elements) {
  if (!isTouch()) {
    return;
  }
  for (const element of elements) {
    if (!(element instanceof Node)) {
      continue;
    }
    const texts = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    while (texts.nextNode()) {
      const said = forTouch(texts.currentNode.data);
      if (said !== texts.currentNode.data) {
        texts.currentNode.data = said;
      }
    }
  }
}
