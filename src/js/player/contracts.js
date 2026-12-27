/*
 * Contracts for being teleported by Singularity.
 *
 * What: nobody is sent to a spot of the Marked Teleporter before they signed a contract for it. One contract is for
 *   one teleport. The headmaster and whoever has Singularity always have a contract, so between them nobody is asked.
 * How: on the host, sendForPlayer() in player/singularity.js calls offerContract() with what happens after signing. The
 *   host keeps the offer in `offers` for SIGN_SECONDS and shows it to the player it is for: "contract" for a friend
 *   (net/singularity-messages.js), receiveContract() for the host. Their own game answers with settleContract().
 *   G.set.contracts says what your game answers for you, see CONTRACT_RULES. "on" and "off" are for the next contract
 *   only and then go back to "ask". The setting belongs to the browser, not to the world.
 *   The card with the question is ui/contract-card.js. K signs and N refuses (player/input.js).
 * Exports: SIGN_SECONDS, CONTRACT_RULES, contractRule, setContractRule, isContractCommand, runContractCommand,
 *   hasStandingContract, offerContract, settleContract, receiveContract, answerContract, stepContracts, clearContracts.
 * Careful: only the host decides that somebody is teleported, and only the player whom a contract is for can sign it.
 *   Time is measured with performance.now(), because a game in a background tab draws no frames.
 */
import { G, NET, W, saveSettings } from '../core/state.js';
import { tone } from '../core/audio.js';
import { netSend } from '../net/link.js';
import { tellPlayer } from '../entities/guardians.js';
import { say } from '../ui/log.js';
import { hideContract, showContract } from '../ui/contract-card.js';
import { ownsPower } from './claims.js';

export const SIGN_SECONDS = 30;
/** The host waits a little longer than the card is shown, for a slow connection. */
const HOST_SECONDS = SIGN_SECONDS + 3;

/** The setting: { label, says, answer true or false or none, once }. */
export const CONTRACT_RULES = {
  ask: { label: 'Ask me', says: 'You are asked every time.' },
  always: {
    label: 'Always on',
    says: 'You sign every contract, from everybody, until you change this.',
    answer: true,
  },
  never: { label: 'Always off', says: 'You refuse every contract until you change this.', answer: false },
  on: {
    label: 'On (next one)',
    says: 'You sign the next contract. After that you are asked again.',
    answer: true,
    once: true,
  },
  off: {
    label: 'Off (next one)',
    says: 'You refuse the next contract. After that you are asked again.',
    answer: false,
    once: true,
  },
};

/** Host: number of the contract -> { from peer id, to peer id, name, n spot, dimension, until, onSigned }. */
const offers = new Map();
let lastNumber = 0;
/** The contract you are being asked about: { i number, by, n spot, until }. */
let asked = null;

// ---- the setting ----

export const contractRule = () => (Object.hasOwn(CONTRACT_RULES, G.set.contracts) ? G.set.contracts : 'ask');

/** Also answers a contract that is waiting. */
export function setContractRule(rule) {
  G.set.contracts = rule;
  saveSettings();
  if (asked) {
    answerByRule();
  }
}

const COMMAND =
  /^(?:(?:turn|set|switch) )?(?:my )?(?:teleport )?contracts? (?:to )?(always on|always off|on|off|ask|ask me)$/;
const RULE_FOR = {
  'always on': 'always',
  'always off': 'never',
  on: 'on',
  off: 'off',
  ask: 'ask',
  'ask me': 'ask',
};

export const isContractCommand = (text) => COMMAND.test(text);

/** "contracts always on". Returns the message to show. */
export function runContractCommand(text) {
  const rule = RULE_FOR[text.match(COMMAND)[1]];
  setContractRule(rule);
  return `Teleport contracts: ${CONTRACT_RULES[rule].label.toLowerCase()}. ${CONTRACT_RULES[rule].says}`;
}

// ---- on the host ----

const isHeadmaster = (id) => (id === NET.me ? G.role : G.roles[id]) === 'headmaster';

/** Host: `who` is using Singularity on `player`. True when one of them is the headmaster and the other has the power. */
export const hasStandingContract = (who, player) =>
  isHeadmaster(player.id) ||
  (isHeadmaster(who.id) && NET.others.has(player.id) && ownsPower(NET.others.get(player.id), 'singularity'));

/** Host: ask `player` to let `who` send them to the spot called `n`. */
export function offerContract(who, player, n, onSigned) {
  if ([...offers.values()].some(({ to }) => to === player.id)) {
    tellPlayer(who.id, `${player.name} is still reading another contract.`);
    return;
  }
  const i = ++lastNumber;
  offers.set(i, {
    from: who.id,
    to: player.id,
    name: player.name,
    n,
    dimension: W.dimension,
    until: performance.now() + HOST_SECONDS * 1000,
    onSigned,
  });
  tellPlayer(who.id, `${player.name} has to sign your contract for \u201c${n}\u201d first.`);
  if (player.id === NET.me) {
    receiveContract(i, who.name, n);
  } else {
    netSend({ k: 'contract', to: player.id, i, n, b: who.name });
  }
}

/** Host: the player with this peer id signed or refused contract number i. */
export function settleContract(peerId, i, signed) {
  const offer = offers.get(i);
  if (!offer || offer.to !== peerId) {
    return;
  }
  offers.delete(i);
  if (offer.from !== NET.me && !NET.others.has(offer.from)) {
    tellPlayer(peerId, 'Whoever offered you that contract has left.');
  } else if (!signed) {
    tellPlayer(offer.from, `${offer.name} didn\u2019t sign your contract for \u201c${offer.n}\u201d.`);
  } else if (offer.dimension !== W.dimension) {
    tellPlayer(offer.from, `\u201c${offer.n}\u201d is in another dimension now.`);
  } else {
    offer.onSigned();
  }
}

// ---- being asked ----

export function receiveContract(i, by, n) {
  asked = { i, by, n, until: performance.now() + SIGN_SECONDS * 1000 };
  if (!answerByRule()) {
    tone(700, 0.25, 'triangle', 900);
    drawCard();
  }
}

/** Answer as the setting says. False when it says to ask. */
function answerByRule() {
  const { answer, once } = CONTRACT_RULES[contractRule()];
  if (answer === undefined) {
    return false;
  }
  if (once) {
    G.set.contracts = 'ask';
    saveSettings();
  }
  if (!answer) {
    say(`You refused a contract from ${asked.by}, as your setting says.`);
  }
  answerContract(answer);
  return true;
}

/** Sign or refuse. False when there is no contract. */
export function answerContract(signed) {
  if (!asked) {
    return false;
  }
  const { i } = asked;
  asked = null;
  hideContract();
  if (NET.client) {
    netSend({ k: 'signed', i, v: signed ? 1 : 0 });
  } else {
    settleContract(NET.me, i, signed);
  }
  return true;
}

const drawCard = () =>
  showContract(asked, Math.ceil((asked.until - performance.now()) / 1000), answerContract);

/** Four times a second: the countdown, and contracts that nobody answered. */
export function stepContracts(now = performance.now()) {
  if (asked && now >= asked.until) {
    asked = null;
    hideContract();
    say('You didn\u2019t sign the contract in time.');
  } else if (asked) {
    drawCard();
  }
  for (const [i, offer] of offers) {
    if (now >= offer.until || (offer.to !== NET.me && !NET.others.has(offer.to))) {
      offers.delete(i);
      tellPlayer(offer.from, `${offer.name} didn\u2019t answer your contract for \u201c${offer.n}\u201d.`);
    }
  }
}

/** When another world starts. */
export function clearContracts() {
  offers.clear();
  asked = null;
  hideContract();
}
