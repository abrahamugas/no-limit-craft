/*
 * Typed words for your private space (player/private-space.js).
 *
 * What: "make a big private space", "let sam in", "keep the golems out", "remove my private space".
 * How: runSpaceOrder() returns false when the words are about something else, so that other commands get their turn.
 *   Letting in and keeping out only count while you have a private space.
 * Exports: runSpaceOrder.
 * Careful: needs no permission for commands, because it only touches your own domain.
 */
import { playerId } from '../core/identity.js';
import { otherPlayers } from '../net/link.js';
import { askSpace, myDomain, putSpaceHere } from '../player/private-space.js';
import { SPACE_SIZES } from '../world/private-space.js';
import { realmOf } from '../world/frost-realm.js';
import { say } from '../ui/log.js';

const SPACE = /\b(?:(?:private|personal|secret) (?:space|place|area|spot|zone|room)|own space)\b/;
const MAKE = /^(?:make|create|open|build|add|put|select|choose|give me|i want|i need)\b/;
const END = /^(?:remove|delete|close|end|clear|take away|stop)\b/;
const INTO =
  '(?: (?:to|of))?(?: (?:my|the))?(?: private| personal| secret| own)?(?: (?:space|place|area|spot|zone|room))?$';
const LET = new RegExp('^(?:let|allow|invite) (.+?)(?: to)?(?: come| go| get)? (?:in|inside|into)' + INTO);
const KEEP = new RegExp('^(?:keep|lock|send) (.+?) out' + INTO);

/** What the words name: a peer id, 'all', 'own' or 'wild'. */
function whoIs(words) {
  const friend = otherPlayers().find(({ name }) => name.toLowerCase() === words);
  if (friend) {
    return friend.id;
  }
  if (/\b(golems?|servants?|cairnroots?|guardians?)\b/.test(words)) {
    return 'own';
  }
  if (/\b(creatures?|animals?|mobs?|monsters?)\b/.test(words)) {
    return 'wild';
  }
  return /^(everyone|everybody|all|all players|the others|others|my friends|friends)$/.test(words)
    ? 'all'
    : '';
}

/** `text` is normalized. Returns true when it was about the private space. */
export function runSpaceOrder(text) {
  if (SPACE.test(text) && MAKE.test(text)) {
    if (!myDomain()) {
      say('A private space is only possible inside your own open domain.');
      return true;
    }
    const size = SPACE_SIZES.find(({ name }) => text.includes(name.toLowerCase())) || SPACE_SIZES[1];
    putSpaceHere(size.r);
    return true;
  }
  if (!realmOf(playerId())?.space) {
    return false;
  }
  if (SPACE.test(text) && END.test(text)) {
    askSpace({ a: 'end' });
    return true;
  }
  const letIn = text.match(LET);
  const [, words] = letIn || text.match(KEEP) || [];
  if (!words) {
    return false;
  }
  const who = whoIs(words);
  if (!who) {
    say(`There is no \u201c${words}\u201d here.`);
    return true;
  }
  askSpace({ a: 'let', w: who, v: letIn ? 1 : 0 });
  return true;
}
