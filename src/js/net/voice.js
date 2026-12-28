/*
 * Talking to the other players of a world.
 *
 * What: whoever turns voice on hears everybody else who did, and is heard if they have a microphone.
 * How: sound goes straight from browser to browser (WebRTC), one link for each two players. Only setting a link up
 *   goes through the room:
 *     presence v [turn, mic]     voice is on. turn is a new number each time it is turned on, mic 1 or 0 for muted
 *     { k 'voice', to, n, t, f, o }   an offer: n number of the call, t the turn of the caller, f of the one called
 *     { k 'voice', to, n, a }         the answer
 *   The player with the lower peer id calls. stepVoice() compares who has voice on with the links there are, starts and
 *   ends them, and calls again when one breaks.
 * Exports: canTalk, voiceIsOn, joinVoice, leaveVoice, voicePresence, readVoice, receiveVoice, toggleMic, toggleSilence,
 *   voiceState, stepVoice.
 * Careful: nobody is heard, connected or even asked for a microphone before they turn voice on themselves. In public
 *   worlds it stays off: the server says so (NET.room.mayTalk) and passes no offers on, because a link shows both
 *   players each other's internet address. There is no relay, so a few strict networks can't connect.
 */
import { G, NET } from '../core/state.js';
import { say } from '../ui/log.js';
import { drawVoice } from '../ui/voice-panel.js';
import { friendsAreHere, netSend, otherPlayers } from './link.js';

/** Everybody sends their voice to everybody, so a big group is too much for a home connection. */
const MAX_TALKING = 8;
const STEP_MS = 250;
const GATHER_MS = 2000;
const CONNECT_MS = 15000;
const RETRY_MS = 3000;
const SLOW_RETRY_MS = 20000;
/** An offer can be here before the presence of whoever sent it. */
const EARLY_MS = 6000;
const MAX_SDP = 20000;
/** How often to listen for who speaks, and how long a name stays lit, so that it doesn't flicker between words. */
const LISTEN_MS = 80;
const LIT_MS = 400;
const LOUD = 0.02;
const OFFERS = { most: 8, in: 10000 };
/** They only tell a browser its own address. No sound goes through them. */
const SERVERS = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];

const PUBLIC = 'Voice is off in public worlds, because strangers can come in.';

const voice = {
  on: false,
  joining: false,
  turn: 0,
  mic: null, // our MediaStream, or null when we only listen
  muted: false,
  meter: null, // { context, analyser, samples } for our own loudness
  timer: 0,
  listener: 0,
  spokeAt: -Infinity, // when we were loud last
};
/** peer id -> { pc, turn theirs, n, caller, since, audio, wasOn, spokeAt } */
const links = new Map();
/** peer id -> { tries, at } when to call again. */
const retries = new Map();
/** Players whose voice you turned off for yourself. */
const silenced = new Set();
/** peer id -> when their last offers came. */
const offers = new Map();
/** Who had voice on at the last look, to tell when somebody starts. */
let talkers = new Set();
let calls = 0;

const now = () => performance.now();
export const voiceIsOn = () => voice.on;

/** Is there anything to talk or listen with? Browsers tell this without asking for the microphone. */
export async function canTalk() {
  if (!window.RTCPeerConnection || !navigator.mediaDevices?.enumerateDevices) {
    return false;
  }
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices.some(({ kind }) => kind === 'audioinput' || kind === 'audiooutput');
  } catch (error) {
    return false;
  }
}

/** Only the server knows whether a world is public. The Claude page has none: only invited people can open it. */
const isAllowed = () => !NET.room?.mayTalk || NET.room.mayTalk();

// ---- turning it on and off ----

/** Returns [stream or null, what to tell the player]. */
async function openMic() {
  try {
    const audio = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
    return [await navigator.mediaDevices.getUserMedia({ audio }), ''];
  } catch (error) {
    return [
      null,
      error.name === 'NotAllowedError'
        ? 'Your browser doesn\u2019t let the game use the microphone, so you only listen. Allow it for this page, then turn voice off and on again.'
        : 'No microphone found, so you only listen.',
    ];
  }
}

function startMeter(stream) {
  try {
    const context = new AudioContext();
    const analyser = context.createAnalyser();
    analyser.fftSize = 512;
    context.createMediaStreamSource(stream).connect(analyser);
    return { context, analyser, samples: new Float32Array(analyser.fftSize) };
  } catch (error) {
    return null; // Only the light next to your own name is missing.
  }
}

function closeMic(stream, meter) {
  stream?.getTracks().forEach((track) => track.stop());
  meter?.context.close().catch(() => {});
}

export async function joinVoice() {
  if (voice.on || voice.joining) {
    return;
  }
  const room = NET.room;
  if (!room || !friendsAreHere()) {
    say('Nobody else is here to talk to yet.');
    return;
  }
  if (!isAllowed()) {
    say(PUBLIC);
    return;
  }
  if (otherPlayers().filter((other) => other.voice).length >= MAX_TALKING - 1) {
    say(`Only ${MAX_TALKING} players can talk at once. Try again when somebody stops.`);
    return;
  }
  voice.joining = true;
  const [mic, problem] = await openMic();
  voice.joining = false;
  if (NET.room !== room || !isAllowed()) {
    // They left the world, or it became public, while the browser asked.
    closeMic(mic);
    return;
  }
  Object.assign(voice, { on: true, mic, muted: false, turn: voice.turn + 1, meter: mic && startMeter(mic) });
  mic?.getAudioTracks()[0].addEventListener('ended', () => {
    if (voice.mic === mic) {
      say('Your microphone is gone. Turn voice off and on again to use another one.');
      voice.mic = null;
    }
  });
  voice.timer = setInterval(stepVoice, STEP_MS);
  voice.listener = setInterval(listen, LISTEN_MS);
  addEventListener('pointerdown', playAll);
  addEventListener('keydown', playAll);
  say(problem || 'Voice is on. Everybody here who turns it on can hear you. Press U to mute yourself.');
  stepVoice();
}

export function leaveVoice() {
  if (!voice.on) {
    return;
  }
  clearInterval(voice.timer);
  clearInterval(voice.listener);
  removeEventListener('pointerdown', playAll);
  removeEventListener('keydown', playAll);
  [...links.keys()].forEach(hangUp);
  retries.clear();
  closeMic(voice.mic, voice.meter);
  Object.assign(voice, { on: false, mic: null, meter: null, muted: false });
  drawVoice(null);
}

export function toggleMic() {
  if (!voice.on) {
    say('Voice is off. Choose Chat, then Voice, to talk.');
  } else if (!voice.mic) {
    say('You only listen, because the game has no microphone to use.');
  } else {
    voice.muted = !voice.muted;
    voice.mic.getAudioTracks().forEach((track) => {
      track.enabled = !voice.muted;
    });
    drawVoice(voiceState());
  }
}

/** Stop hearing one player, or hear them again. Nobody else notices. */
export function toggleSilence(peerId) {
  if (!silenced.delete(peerId)) {
    silenced.add(peerId);
  }
  const audio = links.get(peerId)?.audio;
  if (audio) {
    audio.muted = silenced.has(peerId);
  }
  drawVoice(voiceState());
}

// ---- what others know about us, and we about them ----

/** For our presence: null while voice is off. */
export const voicePresence = () => (voice.on ? [voice.turn, voice.mic && !voice.muted ? 1 : 0] : null);

/** The same from another player, checked: { turn, mic } or null. */
export function readVoice(value) {
  if (!Array.isArray(value) || !Number.isSafeInteger(value[0]) || value[0] < 1) {
    return null;
  }
  return { turn: value[0], mic: value[1] === 1 };
}

// ---- links ----

function hangUp(peerId) {
  const link = links.get(peerId);
  if (link) {
    links.delete(peerId);
    link.pc.onconnectionstatechange = null;
    link.pc.close();
    link.audio.srcObject = null;
  }
}

function callLater(peerId) {
  const tries = (retries.get(peerId)?.tries || 0) + 1;
  hangUp(peerId);
  retries.set(peerId, { tries, at: now() + (tries < 4 ? RETRY_MS : SLOW_RETRY_MS) });
}

function makeLink(peerId, turn, n, caller) {
  hangUp(peerId);
  const pc = new RTCPeerConnection({ iceServers: SERVERS });
  const audio = new Audio();
  audio.autoplay = true;
  audio.muted = silenced.has(peerId);
  const link = { pc, turn, n, caller, since: now(), audio, spokeAt: -Infinity };
  pc.ontrack = ({ track }) => {
    audio.srcObject = new MediaStream([track]);
    audio.play().catch(() => {}); // Not before the next press then, see playAll().
  };
  pc.onconnectionstatechange = () => {
    if (pc.connectionState === 'connected') {
      retries.delete(peerId);
    }
  };
  links.set(peerId, link);
  return link;
}

/** Some browsers start sound only while a key or button is pressed. */
function playAll() {
  for (const { audio } of links.values()) {
    if (audio.srcObject && audio.paused) {
      audio.play().catch(() => {});
    }
  }
}

/** Wait until the browser knows how it can be reached, but not for long. */
function gathered(pc) {
  return new Promise((resolve) => {
    const look = () => pc.iceGatheringState === 'complete' && resolve();
    pc.addEventListener('icegatheringstatechange', look);
    setTimeout(resolve, GATHER_MS);
    look();
  });
}

const addMic = (pc) => voice.mic.getAudioTracks().forEach((track) => pc.addTrack(track, voice.mic));

/** Run one side of setting up a link. If that fails, it counts as broken and is tried again. */
async function setUp(peerId, link, work) {
  try {
    await work(link.pc, () => links.get(peerId) === link);
  } catch (error) {
    if (links.get(peerId) === link) {
      callLater(peerId);
    }
  }
}

function call(peerId, theirTurn) {
  const n = ++calls;
  const link = makeLink(peerId, theirTurn, n, true);
  return setUp(peerId, link, async (pc, isCurrent) => {
    if (voice.mic) {
      addMic(pc);
    } else {
      pc.addTransceiver('audio', { direction: 'recvonly' });
    }
    await pc.setLocalDescription(await pc.createOffer());
    await gathered(pc);
    if (isCurrent()) {
      netSend({ k: 'voice', to: peerId, n, t: voice.turn, f: theirTurn, o: pc.localDescription.sdp });
    }
  });
}

function answer(peerId, { n, t: turn, o: sdp }) {
  const link = makeLink(peerId, turn, n, false);
  return setUp(peerId, link, async (pc, isCurrent) => {
    await pc.setRemoteDescription({ type: 'offer', sdp });
    if (voice.mic) {
      addMic(pc);
    }
    await pc.setLocalDescription(await pc.createAnswer());
    await gathered(pc);
    if (isCurrent()) {
      netSend({ k: 'voice', to: peerId, n, a: pc.localDescription.sdp });
    }
  });
}

/** Whether this player has not called too often lately. */
function mayCall(peerId) {
  const times = (offers.get(peerId) || []).filter((time) => now() - time < OFFERS.in);
  offers.set(peerId, [...times, now()].slice(-OFFERS.most));
  return times.length < OFFERS.most;
}

const isSdp = (text) => typeof text === 'string' && text.length > 0 && text.length <= MAX_SDP;

export function receiveVoice(from, message) {
  if (!voice.on || !NET.others.has(from) || !isAllowed() || message.to !== NET.me) {
    return;
  }
  if (isSdp(message.o)) {
    const isForNow =
      message.f === voice.turn && Number.isSafeInteger(message.t) && Number.isSafeInteger(message.n);
    const isRoom = links.has(from) || links.size < MAX_TALKING - 1;
    if (isForNow && from < NET.me && isRoom && mayCall(from)) {
      answer(from, message);
    }
  } else if (isSdp(message.a)) {
    const link = links.get(from);
    if (link?.caller && link.n === message.n && link.pc.signalingState === 'have-local-offer') {
      setUp(from, link, (pc) => pc.setRemoteDescription({ type: 'answer', sdp: message.a }));
    }
  }
}

// ---- keeping up ----

/** Somebody turned voice on: tell a player who could join them. */
async function tellAboutTalkers() {
  const before = talkers;
  const talking = otherPlayers().filter((other) => other.voice);
  talkers = new Set(talking.map(({ id }) => id));
  const starter = talking.find(({ id }) => !before.has(id));
  if (starter && !before.size && !voice.on && isAllowed() && (await canTalk())) {
    say(`${starter.name} turned on voice. To talk along, choose Chat, then Voice.`);
  }
}

/** Runs four times a second while voice is on, and whenever the players here changed (net/peers.js). */
export function stepVoice() {
  tellAboutTalkers();
  if (!voice.on) {
    return;
  }
  if (!NET.room || !G.on || !isAllowed()) {
    const isPublic = NET.room && G.on;
    leaveVoice();
    if (isPublic) {
      say(PUBLIC);
    }
    return;
  }
  for (const [peerId, link] of links) {
    const theirs = NET.others.get(peerId)?.voice;
    const isEarly = !link.caller && now() - link.since < EARLY_MS && NET.others.has(peerId);
    const state = link.pc.connectionState;
    if (theirs ? theirs.turn !== link.turn && !isEarly : !isEarly) {
      hangUp(peerId);
      retries.delete(peerId);
    } else if (
      state === 'failed' ||
      (state !== 'connected' && !link.wasOn && now() - link.since > CONNECT_MS)
    ) {
      callLater(peerId);
    }
    link.wasOn ||= state === 'connected';
  }
  for (const { id, voice: theirs } of NET.others.values()) {
    const isTime = now() >= (retries.get(id)?.at || 0);
    if (theirs && NET.me < id && !links.has(id) && isTime && links.size < MAX_TALKING - 1) {
      call(id, theirs.turn);
    }
  }
  drawVoice(voiceState());
}

function ownLoudness() {
  if (!voice.meter || voice.muted) {
    return 0;
  }
  const { analyser, samples } = voice.meter;
  analyser.getFloatTimeDomainData(samples);
  return Math.sqrt(samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length);
}

function loudnessOf({ pc }) {
  const source = pc.getReceivers()[0]?.getSynchronizationSources?.()[0];
  return source?.audioLevel || 0;
}

/** Note who speaks right now. */
function listen() {
  if (ownLoudness() > LOUD) {
    voice.spokeAt = now();
  }
  for (const link of links.values()) {
    if (loudnessOf(link) > LOUD) {
      link.spokeAt = now();
    }
  }
}

const isLit = ({ spokeAt }) => now() - spokeAt < LIT_MS;

/** For the panel: { mic 'on', 'muted' or 'none', loud, others [{ id, name, state, loud, silenced }] }. */
export function voiceState() {
  const others = otherPlayers()
    .filter((other) => other.voice)
    .map(({ id, name, voice: theirs }) => {
      const link = links.get(id);
      const isConnected = link?.pc.connectionState === 'connected';
      const isStuck = !isConnected && (retries.get(id)?.tries || 0) >= 2;
      return {
        ...{ id, name, silenced: silenced.has(id) },
        state: isConnected ? (theirs.mic ? 'on' : 'muted') : isStuck ? 'stuck' : 'connecting',
        loud: isConnected && theirs.mic && isLit(link),
      };
    });
  const mic = !voice.mic ? 'none' : voice.muted ? 'muted' : 'on';
  return { mic, loud: mic === 'on' && isLit(voice), others };
}
