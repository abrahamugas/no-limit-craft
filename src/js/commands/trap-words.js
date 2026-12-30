/*
 * Understanding a typed trap: "make a trap that sucks them in and then explodes them out and starts burning them".
 *
 * What: which steps the trap has, in the order of the words, and which words nobody understood.
 * How: trapWish() finds every word of WORDS in the sentence, from left to right. "for 5 seconds" belongs to the step before
 *   it, and "without fire" takes a step out. What is left after that and after the small words of FILLER is `unknown`.
 *   A trap without any step holds, like a trap does.
 *   isTrapOrder() tells a trap, the thing, from trapping somebody ("trap the cow", "make a trap around sam") and from
 *   something else to build ("trap room", "fly trap").
 * Exports: isTrapOrder, isClearTraps, trapWish.
 * Careful: only words in here, no game. commands/trap-orders.js does something with them. "ice trap" is a trap that
 *   freezes, but for the ice itself it is any trap.
 */
import { cleanSteps } from '../data/trap-steps.js';
import { findCreatureKey } from './parse.js';

const THEM =
  '(?:them|him|her|it|you|people|everyone|everybody|players?|mobs?|creatures?|somebody|someone|whoever)';
/** [step, words]. Of two that begin at the same place the longer one counts. */
const WORDS = [
  ['suck', `suck\\w*|vacuum\\w*|slurp\\w*|(?:pull|drag|draw)(?:s|ed|ing)?`],
  [
    'pit',
    `(?:pull|drag|suck)(?:s|ing)? ${THEM} (?:under|down)\\w*|fall(?:s|ing)?|drop(?:s|ped|ping)?|sink(?:s|ing)?|swallow\\w*|bur(?:y|ies|ying)|pits?|holes?|trap ?doors?`,
  ],
  [
    'hold',
    `hold(?:s|ing)?|traps? ${THEM}|trapping|catch(?:es|ing)?|grab(?:s|bing)?|cag(?:es?|ing)|lock(?:s|ing)?|keep(?:s|ing)?|tie(?:s)?|tying|wrap(?:s|ping)?|tangl\\w*|grip(?:s|ping)?|stuck|stick(?:s|ing|y)?|stop(?:s|ping)?`,
  ],
  ['freeze', `freez\\w*|froz\\w*|ice|icy`],
  ['squeeze', `squeez\\w*|crush\\w*|squash\\w*|squish\\w*|smash\\w*|crunch\\w*`],
  [
    'hurt',
    `hurt\\w*|hit(?:s|ting)?|stab\\w*|spik\\w*|punch\\w*|damag\\w*|attack\\w*|bit(?:es?|ing)|kill\\w*|pok\\w*|sting\\w*|shock\\w*|zap\\w*|electrocut\\w*|lightning|drain\\w*`,
  ],
  [
    'throw',
    `throw\\w*|launch\\w*|fling\\w*|toss\\w*|yeet\\w*|shoot(?:s|ing)?|spit(?:s|ting)?|bounc\\w*|fly(?:ing)?|push\\w*|kick\\w*|lift\\w*`,
  ],
  ['explode', `explo\\w*|blow(?:s|ing)?|blast\\w*|boom\\w*|bomb\\w*|burst\\w*|detonat\\w*|erupt\\w*|tnt`],
  ['burn', `burn\\w*|fires?|fir(?:y|ey)|flam\\w*|lava|ignit\\w*|scorch\\w*|roast\\w*|cook\\w*|melt\\w*`],
  ['poison', `poison\\w*|toxic|venom\\w*|acid`],
  ['infect', `infect\\w*|corrupt\\w*|servants?|possess\\w*|convert\\w*`],
  ['slow', `slow\\w*`],
  ['dizzy', `dizz\\w*|spin\\w*|confus\\w*`],
  ['blind', `blind\\w*`],
].map(([key, words]) => [key, new RegExp(`\\b(?:${words})\\b`, 'g')]);

const FILLER = new Set(
  (
    'a an the my this that these those which who whoever what when where if and or but so also then next after before while until once ' +
    'to in into inside out outside up down away off on onto over at of for from with by around under underground ' +
    'it its is are be was do does did will would should can could gets get got go goes going make makes making made ' +
    "let lets let's have has having give gives want i me you we they them their him his her he she us your there here " +
    'build create put place lay set sets setting plant grow add turn turns turning start starts starting begin begins ' +
    'like just really very super all everyone everybody people person player players friend friends enemy enemies somebody someone anybody anyone ' +
    'mob mobs creature creatures animal animals monster monsters thing things near close by walk walks walking step steps stepping stand stands touch touches come comes coming ' +
    'trap traps type kind sort one another some new cool please ok first second last finally again back back hard fast far high air sky ground floor feet ' +
    'long time little bit lot big giant huge small tiny hidden secret invisible sneaky moss mossy gloomroot gloom plants vine vines thorn thorns snow snowy ' +
    'seconds second secs sec minute minutes pieces death alive'
  ).split(' '),
);
const NUMBERS = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  twenty: 20,
};
const SECONDS = new RegExp(`\\b(?:for )?(\\d+|${Object.keys(NUMBERS).join('|')}) (?:seconds?|secs?)\\b`);
/** At the end of what comes before a step. */
const NOT = /\b(?:without|not|no|don'?t|doesn'?t|never)(?: \w+)?\s*$/;

const OTHER_THING =
  /\btraps? (?:rooms?|dungeons?|houses?|courses?|parks?|machines?|chambers?)\b|\b(?:fly ?|venus )traps?\b/;
const MAKE = /^(?:make|build|create|put|place|lay|set|plant|grow|add|give me|i want|i need)\b/;
const CLEAR = /^(?:remove|delete|clear|take away|break|destroy|get rid of|cancel)\b.*\btraps?\b/;
const NOT_MAKING = /^(?:golems?|let|free|open|release|stop|where|how|what|why)\b/;
const AROUND = /\btraps? (?:for|around|over|on)\b/;

export const isClearTraps = (text) => CLEAR.test(text);

/** `text` is normalized. Is it about a trap to put down? */
export function isTrapOrder(text) {
  if (!/\btraps?\b/.test(text) || NOT_MAKING.test(text) || OTHER_THING.test(text) || isClearTraps(text)) {
    return false;
  }
  const isThing =
    MAKE.test(text) ||
    /^(?:(?!trap\b)[\w-]+ ){1,4}traps?\b(?! (?:the|a|an|him|her|them|it)\b)/.test(text) ||
    /^traps? (?:that|which|to|with)\b/.test(text);
  // Around somebody it closes at once, like it always did, unless the words say what else it does.
  return isThing && !(AROUND.test(text) && trapWish(text).isPlain);
}

/** { steps: [[key, seconds], ...], unknown: [words], isPlain no step was named }. `kind`: 'frost' for the ice. */
export function trapWish(text, kind) {
  // The name of the thing says nothing about what it does.
  let words = text
    .replace(/[^\w' -]+/g, ' ')
    .replace(/-/g, ' ')
    .replace(/\s+/g, ' ');
  if (kind === 'frost') {
    words = words
      .replace(/\b(?:ice|icy|frozen) (?=traps?\b)/, '')
      .replace(/\b(?:of|out of|from|with) ice\b/, '');
  }
  const found = [];
  for (const [key, pattern] of WORDS) {
    for (const match of words.matchAll(pattern)) {
      found.push({ key, from: match.index, to: match.index + match[0].length });
    }
  }
  found.sort((a, b) => a.from - b.from || b.to - a.to);
  const steps = [];
  let rest = '';
  let end = 0;
  let dropped = false;
  found.push({ key: null, from: words.length, to: words.length });
  for (const { key, from, to } of found) {
    if (from < end) {
      continue;
    }
    let between = words.slice(end, from);
    const time = between.match(SECONDS);
    if (time && steps.length && !dropped) {
      steps[steps.length - 1][1] = NUMBERS[time[1]] || +time[1];
    }
    between = between.replace(SECONDS, ' ');
    dropped = !!key && NOT.test(between);
    rest += ` ${dropped ? between.replace(NOT, ' ') : between}`;
    if (key && !dropped && steps[steps.length - 1]?.[0] !== key) {
      steps.push([key, 0]);
    }
    end = to;
  }
  const unknown = rest.split(' ').filter((word) => word && !FILLER.has(word) && !findCreatureKey(word));
  return {
    steps: cleanSteps(steps.length ? steps : [['hold', 6]]),
    unknown: [...new Set(unknown)],
    isPlain: !steps.length,
  };
}
