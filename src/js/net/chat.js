/*
 * Chat between the players of a world.
 *
 * What: sends what you write to everybody in the world and shows what they write.
 * How: a message is { k 'chat', t text }. It goes straight to every player, not through the host's checks: rank and
 *   permission for commands don't matter. The name in front is the one the sender plays under (net/peers.js),
 *   never one from the message.
 * Exports: chatWords, sendChat, receiveChat.
 * Careful: never trust a message. It is shown as plain text, cut to 200 letters, and whoever sends too many at once is
 *   not shown for a while. The limit for yourself is lower, so an honest player never loses one that way.
 */
import { G, NET } from '../core/state.js';
import { say, sayChat } from '../ui/log.js';
import { golemOrder } from '../player/gloomroot.js';
import { handOrder } from '../player/shadow-hands.js';
import { normalize } from '../commands/parse.js';
import { friendsAreHere, netSend, nickname } from './link.js';

const MAX_LETTERS = 200;
const WINDOW_MS = 10000;
const OWN_LIMIT = 6;
const FRIENDS_LIMIT = 8;

/** Peer id, or 'me', -> when their last messages came. */
const recent = new Map();

const SEND = /^\s*\/?\s*send(?![\w'\u2019-])[\s:,]*/i;
/** "send me to the castle", "send me home" and "send 10 70 20" take you somewhere. */
const TRIP = /^send (?:me )?(?:to\b|(?:home|back|spawn)[.!]?$|back to\b|-?\d+[ ,]+-?\d+[ ,]+-?\d+)/;

/** The message in "send hello", '' when there is nothing after "send", or null when it is another command. */
export function chatWords(raw) {
  const text = normalize(raw);
  if (!SEND.test(raw) || TRIP.test(text) || golemOrder(text) || handOrder(text)) {
    return null;
  }
  return raw.replace(SEND, '').trim();
}

/** One line without control characters or marks that turn the writing direction around. */
const clean = (text) =>
  [...text.replace(/[\p{Cc}\s]+/gu, ' ').replace(/[\u202a-\u202e\u2066-\u2069]/g, '')]
    .slice(0, MAX_LETTERS)
    .join('')
    .trim();

/** Whether this message is within the limit. Counts it if so. */
function mayWrite(who, limit) {
  const now = performance.now();
  const times = (recent.get(who) || []).filter((time) => now - time < WINDOW_MS);
  const allowed = times.length < limit;
  recent.set(who, allowed ? [...times, now] : times);
  return allowed;
}

export function sendChat(words) {
  const text = clean(words);
  if (!text) {
    say('Write your message after Send, like: send hello');
  } else if (!friendsAreHere()) {
    say('Nobody else is here to read that yet.');
  } else if (!mayWrite('me', OWN_LIMIT)) {
    say('Slow down a little, then send it again.');
  } else {
    netSend({ k: 'chat', t: text });
    sayChat(nickname(), text);
  }
}

export function receiveChat(from, message) {
  const sender = NET.others.get(from);
  const text = typeof message.t === 'string' ? clean(message.t.slice(0, 4 * MAX_LETTERS)) : '';
  if (G.on && sender && text && mayWrite(from, FRIENDS_LIMIT)) {
    sayChat(sender.name, text);
  }
}
