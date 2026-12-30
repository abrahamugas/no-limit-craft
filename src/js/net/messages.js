/*
 * Handling messages from other players.
 *
 * What: decides what to do with every message that arrives in the shared room.
 * How: a message is a small object whose `k` says what kind it is. Optional `to` addresses one peer.
 *   From a client to the host:
 *     hello { u player id }      "send me the world"
 *     hit { i id, d damage, f effect, v [x, z] }   I hit a creature
 *     hits { d damage, f effect, l [[i id, x, z]] }   my power hit several creatures
 *     rise { e indexes, b block name, s seconds }     raise blocks that go away again
 *     egg { m type, p [x, y, z], l }               spawn a creature (l: a training dummy that vanishes)
 *     bomb { p, d }                                my explosion, apply it to creatures
 *     grow { c creature id } or { i index, r radius, d 1 for a tunnel }   my Gloomroot moss grows here
 *     grow { p peer id }                           my moss closes around this player
 *     unmoss { i index } or { all }                break my moss, or clear all of it
 *     raise { c call, still, grow, leave, burst or free, t whom }   two more guardians, or an order for all of mine
 *     strike { p peer id, d damage, f effect }     I hit a player (player/golem-burst.js)
 *     task { i creature id, t text, b both }       a task for my guardians
 *     cmd { t text }                               run this world command for me
 *     mine { l: [[names, only for a while], ...] }   the powers I have (player/claims.js)
 *     robbed, got                                  the ice stole something (net/steal-messages.js)
 *     rank { id, r }  /  allow { id, v }           change someone's rank or command permission
 *   From the host:
 *     init { s seed, t terrain, n name, m mode, z size, d dimension, c castles, h school version,
 *            w world id }
 *                                                  the world to load; sent again when everybody travels
 *     pw { a action, p power, l level }            a headmaster changed your powers
 *     own { l: [[power name, player id, nickname], ...] }   who has which power
 *     lose { o power name, n who has it }          a power you can't keep
 *     ed { e edits }                               saved edits, in batches
 *     roles { r ranks, a allowed }                 everyone's rank and command permission
 *     env { t time, r rain, g gravity }            time of day, weather, gravity
 *     moss { e rows }                              moss that grew or went (world/moss.js)
 *     rob, loot, gone, unrob, unloot               the ice steals something (net/steal-messages.js)
 *     gift { b block, n amount }                   blocks a guardian collected for you
 *     rootburst { l [[x, y, z], ...] }             the look of golems that burst
 *     thorns { x extra damage }                    your hits on players hurt for a while
 *     struck { d damage, c cause }                a player or their golems hurt you
 *     out { p peer id }                            the owner removed this player (net/removing.js)
 *     tell { t text }                              the answer to your command
 *     boom { p }                                   show an explosion
 *     mobs { o offset, l last, m rows }            creature positions (see net/sync.js)
 *   Snowcrown's messages are listed in net/snow-messages.js, the storm's in net/storm-messages.js and those of
 *   the plant power in net/plant-messages.js. Singularity's are in net/singularity-messages.js and those of
 *   alchemy in net/alchemy-messages.js. Players in moss: net/moss-messages.js. Shadow hands and
 *   the attacks that are stronger against players: net/shadow-messages.js.
 *   The creatures of the private dimensions and their gear: net/native-messages.js.
 *   The G moves of that gear: net/gear-messages.js.
 *   What is in chests: net/chest-messages.js.
 *   Private dimensions: "pocket", "letin", "pocketgo" and "knock" are in player/pockets.js, "immune" is in player/immunity.js, and
 *   "pockets" { l rows, g guests }, the list of them, in world/pockets.js.
 *   Mimic's copies and living suits: net/mimic-messages.js.
 *   From anyone:
 *     chat { t text }   shown to everybody (net/chat.js)
 *     voice { n, t, f, o } or { n, a }   sets up talking with one player (net/voice.js)
 *     set { e edits, b they were broken, u from the host: the player number of whose command it was }   door { e edits }   cust { d description }   shot { p, v, s speed, c colour }
 *     bloom { p, v, s reach }   the look of a Bloomburst
 *     crownfall { p, s reach }   the look of Snowcrown's huge move
 *     rocket { t kind, p, v direction }   somebody shot a rocket with Rocket Fists
 *     look { t type, p, v direction, s size, d seconds, c colours, f follows the sender }   a power move
 * Exports: handleMessage, sendWorldTo.
 * Careful: never trust a message. Every field is type-checked and clamped here, and what a sender may
 *   do depends on the rank the HOST has recorded for them, not on anything they claim. Visitors may
 *   only send door changes, and a door change may only swap one door block for another. Keep these
 *   checks in step with ranks.js.
 */
import { RANK, SMALL_WORLD, BIG_WORLD } from '../core/constants.js';
import { FIRST_POCKET_CELL } from '../core/pocket-map.js';
import { clamp } from '../core/utils.js';
import { G, W, E, NET, pocketAt } from '../core/state.js';
import { BLOCKS } from '../data/blocks.js';
import { CREATURES } from '../data/creatures.js';
import { TERRAINS } from '../data/terrains.js';
import { onBehalfOf } from '../world/edits.js';
import { writeBlock, isCell, middleOf, readCell } from '../world/voxels.js';
import { addCustomBlock } from '../world/custom-blocks.js';
import { loadWorld } from '../world/loader.js';
import {
  spawnCreature,
  removeCreatures,
  hurtCreature,
  changeKind,
  curseIfDemon,
} from '../entities/creatures.js';
import { shoot, explode } from '../entities/projectiles.js';
import { isTrapped, isTurned } from '../entities/servants.js';
import { showBloom } from '../entities/bloom.js';
import { setCount } from '../entities/rootburst.js';
import { beStruck, beThorny, showRootbursts, strikeForPlayer } from '../player/golem-burst.js';
import { LOOK_TYPES, showLook } from '../entities/power-looks.js';
import { raiseForFriend } from '../world/temp-blocks.js';
import { applyMossRows, breakMoss, clearMoss, flushMoss, sendMossTo } from '../world/moss.js';
import { inOthersDomain } from '../world/domain-rule.js';
import { realmOf, sendRealms } from '../world/frost-realm.js';
import { gainItem } from '../player/inventory.js';
import {
  LETS_GO,
  TRAP_REACH,
  growForPlayer,
  raiseForPlayer,
  orderForPlayer,
  taskForPlayer,
} from '../player/gloomroot.js';
import { friendsRocket } from '../player/rocket-fists.js';
import { broadcastRoles, rankRefusal, readRank } from '../ranks.js';
import { receiveChat } from './chat.js';
import { receiveVoice } from './voice.js';
import { isDemon, sendDemons } from '../player/demon.js';
import { checkPowers, holderFor, losePower, readClaims, sendClaims } from '../player/claims.js';
import { normalize } from '../commands/parse.js';
import { isLocalCommand, runWorldCommand } from '../commands/world-commands.js';
import { say } from '../ui/log.js';
import { drawHud } from '../ui/hud.js';
import { isAbilityCommand, runAbilityCommand, applyAbilityChange } from '../commands/ability-commands.js';
import { beginPlaying, arrive } from '../session.js';
import { netSend, everyone } from './link.js';
import { TUNNEL_REACH } from '../player/domain-powers.js';
import { handleMossAnswer, handleMossReport } from './moss-messages.js';
import {
  CHEST_REQUESTS,
  handleChestAnswer,
  handleChestRequest,
  noteChests,
  sendLocksTo,
} from './chest-messages.js';
import { mayBreakChest } from '../world/chests.js';
import { mayEnter } from './invites.js';
import { accountOf, newcomerRank } from './away.js';
import { handleOut, isOut } from './removing.js';
import { handleStealAnswer, handleStealOrder } from './steal-messages.js';
import { STORM_REQUESTS, handleStormAnswer, handleStormRequest, showFriendsBolt } from './storm-messages.js';
import { handlePlantAnswer, handlePlantRequest } from './plant-messages.js';
import {
  SINGULARITY_REQUESTS,
  handleSingularityAnswer,
  handleSingularityRequest,
} from './singularity-messages.js';
import { NATIVE_REQUESTS, handleNativeAnswer, handleNativeRequest } from './native-messages.js';
import { GEAR_REQUESTS, handleGearAnswer, handleGearRequest } from './gear-messages.js';
import { SHADOW_REQUESTS, handleShadowRequest } from './shadow-messages.js';
import {
  ALCHEMY_REQUESTS,
  handleAlchemyAnswer,
  handleAlchemyRequest,
  showFriendsCircle,
  showFriendsFists,
} from './alchemy-messages.js';
import { COPY_REQUESTS, handleCopyAnswer, handleCopyRequest, sendCopiesTo } from './mimic-messages.js';
import { handleSteer, handleWear } from '../player/living-suit.js';
import { handleImmuneRequest } from '../player/immunity.js';
import { handlePocketAnswer, handlePocketRequest, mayRuleHere } from '../player/pockets.js';
import { applyPocketRows, mayBeIn, sendPockets } from '../world/pockets.js';
import { GOLD_FLAG } from '../entities/gold.js';
import { noteBroken } from '../world/broken.js';
import { SNOW_REQUESTS, handleSnowAnswer, handleSnowRequest, showFriendsCrownfall } from './snow-messages.js';

/** The hardest hit there is, that of a shadow hand (entities/shadow-hands.js). */
const MOST_STRUCK = 16000;
const ABILITY_ACTIONS = ['give', 'take', 'change', 'level', 'every'];
const isNumber = (value) => Number.isFinite(value);
const isNumberList = (value) => Array.isArray(value) && value.every(isNumber);

/**
 * Apply a received edit list. `allowed(index, block)` can veto single edits. `by` { id, uid } is who built it, or null
 * for the saved edits of a newcomer.
 */
function applyEdits(edits, allowed, by, isBroken) {
  if (!Array.isArray(edits)) {
    return;
  }
  const changes = [];
  for (const edit of edits.slice(0, 400)) {
    if (!Array.isArray(edit)) {
      continue;
    }
    const [index, block] = edit;
    const validIndex = isCell(index);
    const validBlock = Number.isInteger(block) && (block === 0 || BLOCKS[block]);
    const isFree = validIndex && !W.moss.has(index) && (!by || mayBreakChest(index, by.uid));
    if (isFree && validBlock && (!allowed || allowed(index, block))) {
      changes.push([index, readCell(index), block]);
      writeBlock(index, block);
    }
  }
  if (by) {
    noteChests(changes, by, isBroken);
  }
}

/** Host: a newcomer asked for the world. Send everything they need to rebuild it. */
export function sendWorldTo(peerId) {
  netSend({
    k: 'init',
    to: peerId,
    s: G.world.seed,
    t: G.world.terrain,
    z: G.world.size || SMALL_WORLD,
    g: 1,
    d: W.dimension,
    c: W.castles ? 1 : 0,
    h: G.world.school || 1,
    w: G.world.id,
    n: G.world.name,
    m: G.mode === 'spectator' ? 'creative' : G.mode,
  });
  // Before the blocks that were placed there.
  sendPockets(peerId);
  W.customs.forEach((description) => netSend({ k: 'cust', to: peerId, d: description }));
  const edits = [...W.edits];
  for (let start = 0; start < edits.length; start += 250) {
    netSend({ k: 'ed', to: peerId, e: edits.slice(start, start + 250) });
  }
  sendLocksTo(peerId);
  sendRealms(peerId);
  sendClaims(peerId);
  sendDemons(peerId);
  sendCopiesTo(peerId);
  flushMoss();
  sendMossTo(peerId);
  netSend({ k: 'env', t: G.time, r: G.rain, g: G.g });
  // They may have been here before this world was loaded, which starts the list of ranks anew.
  if (NET.others.has(peerId)) {
    G.roles[peerId] ||= newcomerRank(peerId);
  }
  broadcastRoles();
}

/** Client: the host's regular list of creatures. Create, move and remove ours to match. */
function applyCreatureRows(message) {
  if (message.o === 0) {
    NET.seenMobIds = new Set();
  }
  const byId = new Map(E.mobs.map((creature) => [creature.id, creature]));
  for (const row of message.m) {
    if (!Array.isArray(row) || !CREATURES[row[1]] || !row.slice(2, 9).every(isNumber)) {
      continue;
    }
    const [id, key, x, y, z, yaw, size, flags, owner, soul] = row;
    NET.seenMobIds?.add(id);
    let creature = byId.get(id);
    if (!creature) {
      creature = spawnCreature(key, x, y, z, { id });
    }
    if (!creature) {
      continue;
    }
    if (creature.k !== key) {
      changeKind(creature, key);
    }
    creature.to = [x, y, z];
    creature.yaw = yaw;
    creature.s = clamp(size, 0.2, 5);
    creature.flags = flags & (31 | 64 | 128 | 256 | 512 | 2048 | 4096 | 8192 | 16384 | GOLD_FLAG);
    creature.owner = owner || 0;
    creature.soul = typeof soul === 'string' ? soul.slice(0, 16) : '';
    creature.mad = flags & 32 ? 1 : 0;
  }
  if (message.l && NET.seenMobIds) {
    const departed = E.mobs.filter((creature) => !NET.seenMobIds.has(creature.id));
    if (departed.length) {
      removeCreatures(departed, true);
    }
  }
}

/** Client: messages that only the host may send. */
function handleHostMessage(message) {
  if (message.k === 'init') {
    const joining = NET.waiting;
    NET.waiting = false;
    clearTimeout(NET.retryTimer);
    G.owner = false;
    if (joining) {
      G.role = 'member';
    }
    const size = Array.isArray(message.z) && message.z[0] === BIG_WORLD[0] ? BIG_WORLD : SMALL_WORLD;
    loadWorld(message.s | 0, TERRAINS[message.t] ? message.t : 'isles', null, null, {
      size,
      grown: message.g === 1,
      dimension: message.d,
      castles: message.c !== 0,
      school: [2, 3, 4, 5].includes(message.h) ? message.h : 1,
    });
    if (!joining) {
      arrive();
      return;
    }
    beginPlaying({
      name: String(message.n).slice(0, 24),
      mode: ['creative', 'survival', 'adventure'].includes(message.m) ? message.m : 'creative',
      visit: String(message.w ?? '').slice(0, 30),
    });
    say('You joined ' + G.world.name + '.');
  }
  if (message.k === 'out') {
    handleOut(message.p);
    return;
  }
  if (message.k === 'pockets') {
    applyPocketRows(message.l, message.g);
  }
  if (message.to === NET.me) {
    handlePocketAnswer(message);
  }
  if (message.k === 'ed') {
    applyEdits(message.e);
  }
  if (message.k === 'roles') {
    const previousRole = G.role;
    G.roles = message.r && typeof message.r === 'object' ? message.r : {};
    G.allow = message.a || {};
    const newRole = readRank(G.roles[NET.me]);
    if (newRole) {
      G.role = newRole;
      if (previousRole !== newRole) {
        say('Your rank is now ' + newRole + '.');
      }
    }
    drawHud();
  }
  if (message.k === 'env') {
    if (isNumber(message.t)) {
      G.time = message.t;
    }
    G.rain = message.r ? 1 : 0;
    if (isNumber(message.g)) {
      G.g = clamp(message.g, 0.1, 3);
    }
  }
  if (message.k === 'pw' && message.to === NET.me && ABILITY_ACTIONS.includes(message.a)) {
    applyAbilityChange({
      a: message.a,
      p: message.p || null,
      l: clamp(+message.l || 0, 0, 10),
      from: String(message.from || ''),
    });
  }
  handleSnowAnswer(message);
  handleStormAnswer(message);
  handlePlantAnswer(message);
  handleMossAnswer(message);
  handleSingularityAnswer(message);
  handleAlchemyAnswer(message);
  handleCopyAnswer(message);
  handleNativeAnswer(message);
  handleGearAnswer(message);
  if (message.to === NET.me) {
    handleChestAnswer(message);
  }
  if (message.to === NET.me) {
    handleStealOrder(message);
  }
  if (message.k === 'own') {
    readClaims(message.l);
  }
  if (message.k === 'lose' && message.to === NET.me) {
    losePower(message.o, String(message.n ?? '').slice(0, 16));
  }
  if (message.k === 'moss') {
    applyMossRows(message.e);
  }
  if (message.k === 'gift' && message.to === NET.me && BLOCKS[message.b]) {
    gainItem('b:' + message.b, clamp(Math.round(+message.n) || 1, 1, 999));
  }
  if (message.k === 'rootburst' && Array.isArray(message.l)) {
    showRootbursts(message.l.slice(0, setCount).filter((spot) => isNumberList(spot) && spot.length === 3));
  }
  if (message.k === 'thorns' && message.to === NET.me && isNumber(message.x)) {
    beThorny(message.x);
  }
  if (message.k === 'struck' && message.to === NET.me && isNumber(message.d)) {
    beStruck(clamp(message.d, 0, MOST_STRUCK), String(message.c).slice(0, 24));
  }
  if (message.k === 'tell' && message.to === NET.me) {
    say(String(message.t).slice(0, 200));
  }
  if (message.k === 'boom' && isNumberList(message.p)) {
    explode(new THREE.Vector3(...message.p), 4.5, 6);
  }
  if (message.k === 'mobs' && Array.isArray(message.m) && !NET.waiting) {
    applyCreatureRows(message);
  }
}

const isColor = (value) => /^#[0-9a-f]{6}$/i.test(value);

/** What a friend's power move looks like. */
function showFriendsLook(from, { t, p, v, s, d, c, f, speed }) {
  const points = [p, v].every((list) => isNumberList(list) && list.length === 3);
  if (!points || !LOOK_TYPES.includes(t) || !isNumber(s) || !isNumber(d) || !Array.isArray(c)) {
    return;
  }
  const look = { t, p, v, s: clamp(s, 0.5, 60), d: clamp(d, 0.2, 20), c: [c[0], c[1]] };
  if (look.c.every(isColor)) {
    look.speed = isNumber(speed) ? clamp(speed, 0, 20) : 5;
    showLook(look, f ? NET.others.get(from) : null, true);
  }
}

/** For blocks that a friend broke, see world/broken.js. */
const noteAndAllow = (index, block) => {
  if (!block) {
    noteBroken(index, readCell(index));
  }
  return true;
};

/** Anyone: block edits, doors, invented blocks and shots. */
function handleSharedMessage(from, message, mayBuild, fromHost) {
  if (message.k === 'set' && mayBuild) {
    const forPlayer = fromHost && Number.isSafeInteger(message.u) ? message.u : 0;
    const uid = forPlayer || NET.others.get(from)?.uid || 0;
    const mayChange = (index) => {
      const pocket = NET.hosting && index >= FIRST_POCKET_CELL && pocketAt(middleOf(index));
      return !pocket || mayBeIn(pocket, uid, G.roles[from] === 'headmaster');
    };
    const allowed = (index, block) => mayChange(index) && (!message.b || noteAndAllow(index, block));
    applyEdits(message.e, allowed, { id: from, uid }, !!message.b);
  }
  if (message.k === 'door') {
    applyEdits(message.e, (index, block) => BLOCKS[readCell(index)]?.door && BLOCKS[block]?.door);
  }
  if (message.k === 'cust' && (mayBuild || fromHost) && message.d && message.d.n) {
    addCustomBlock(message.d);
  }
  if (message.k === 'bloom' && isNumberList(message.p) && isNumberList(message.v) && isNumber(message.s)) {
    if (message.p.length === 3 && message.v.length === 3) {
      showBloom(
        new THREE.Vector3(...message.p),
        new THREE.Vector3(...message.v),
        clamp(message.s, 1, 20),
        true,
      );
    }
  }
  if (message.k === 'circle') {
    showFriendsCircle(message);
  }
  if (message.k === 'fists') {
    showFriendsFists(message);
  }
  if (message.k === 'look') {
    showFriendsLook(from, message);
  }
  if (message.k === 'bolt') {
    showFriendsBolt(message);
  }
  if (message.k === 'crownfall') {
    showFriendsCrownfall(message);
  }
  if (message.k === 'rocket' && mayBuild) {
    friendsRocket(from, message);
  }
  const isShot =
    message.k === 'shot' &&
    Array.isArray(message.p) &&
    Array.isArray(message.v) &&
    [...message.p, ...message.v, message.s].every(isNumber) &&
    message.p.length === 3 &&
    message.v.length === 3;
  if (isShot) {
    shoot(new THREE.Vector3(...message.p), new THREE.Vector3(...message.v), clamp(message.s, 1, 60), {
      ghost: 1,
      threat: message.x === 1,
      blast: message.x === 1,
      dmg: 0,
      col: /^#[0-9a-f]{6}$/i.test(message.c) ? message.c : '#ffffff',
    });
  }
}

/** Host: a client uses Gloomroot. Their moss is theirs for good; the rest, and breaking other moss, needs the power. */
function handleGloomroot(from, message, role) {
  const sender = NET.others.get(from);
  if (!sender?.uid) {
    return;
  }
  const { uid } = sender;
  const mayUse = (G.world.gloom || []).includes(uid) && !holderFor(uid, ['gloomroot']);
  if (message.k === 'unmoss') {
    if (message.all) {
      const count = clearMoss(uid);
      const answer = count
        ? `Your moss is gone. ${count} blocks are back as they were.`
        : 'You have no moss here.';
      netSend({ k: 'tell', to: from, t: answer });
    } else {
      breakMoss(message.i, uid, mayUse && !isTrapped(from) && !inOthersDomain(uid, sender.p));
    }
    return;
  }
  if (!mayUse || sender.mode === 'spectator') {
    netSend({ k: 'tell', to: from, t: 'Ask a headmaster of this world for Gloomroot first.' });
    return;
  }
  const mayCommand = RANK[role] >= 2 || !!G.allow[from];
  const who = { id: from, uid, p: sender.p.clone(), yaw: sender.yaw, role, mayCommand };
  if (message.k === 'grow' && G.mode !== 'adventure') {
    const creature = E.mobs.find((candidate) => candidate.id === message.c);
    // The host sees friends a little late, so this is more than their own game allows.
    const reach = TRAP_REACH + 12;
    if (creature && creature.p.distanceTo(who.p) < reach) {
      growForPlayer(who, { creature });
    } else if (NET.others.has(message.p) || message.p === NET.me) {
      const prey = everyone().find(({ id }) => id === message.p);
      if (message.p !== from && prey.p.distanceTo(who.p) < reach) {
        growForPlayer(who, { player: message.p });
      }
    } else if (readCell(message.i) && isNumber(message.r)) {
      const deep = !!message.d && middleOf(message.i).distanceTo(who.p) < TUNNEL_REACH + 8;
      growForPlayer(who, { index: message.i, deep }, clamp(message.r, 1, 3));
    }
  }
  if (message.k === 'raise') {
    if (message.c) {
      orderForPlayer(who, message.c, String(message.t ?? '').slice(0, 60));
    } else {
      raiseForPlayer(who);
    }
  }
  if (message.k === 'task' && typeof message.t === 'string') {
    taskForPlayer(who, message.i, message.t.slice(0, 200), !!message.b);
  }
}

/** The hardest a friend can hit. Snowcrown's boosts and realm make its owner stronger, and so does a potion of strength. */
const hardestHit = (from) => {
  const { crown, effects = [], uid } = NET.others.get(from) || {};
  return crown ? 70 : effects.includes('strength') || isDemon(uid) ? 45 : 25;
};

/** What only a power asks for. */
const ABILITY_REQUESTS = [
  ...[
    'hits',
    'rise',
    'herbs',
    'snapling',
    'core',
    'ice',
    'steal',
    'brew',
    'foresaw',
    'pound',
    'mend',
    'gild',
    'gear',
  ],
  ...['twist', 'zap', 'dread', 'smite', 'hands', 'handtask', 'grow', 'task'],
];

/** Host: an ability of somebody who is in another player's domain. Closing, ending and letting go always work. */
function isCanceledRequest(from, { k, c, v }) {
  const sender = NET.others.get(from);
  const isAbility =
    ABILITY_REQUESTS.includes(k) ||
    (k === 'realm' && !realmOf(sender?.uid)) ||
    (k === 'demon' && !!v) ||
    (['raise', 'handorder'].includes(k) && !LETS_GO.includes(c));
  return isAbility && !!sender && inOthersDomain(sender.uid, sender.p);
}

/** Host: requests from a client who is at least a member. */
function handleClientRequest(from, message, role) {
  if (isCanceledRequest(from, message)) {
    return;
  }
  if (message.k === 'hit') {
    const creature = E.mobs.find((candidate) => candidate.id === message.i);
    if (creature && !(creature.owner && creature.owner === NET.others.get(from)?.uid)) {
      const damage = clamp(+message.d || 0, 0, hardestHit(from));
      const effect = typeof message.f === 'string' ? message.f : null;
      const direction = isNumberList(message.v) ? new THREE.Vector3(message.v[0], 0, message.v[1]) : null;
      creature.hitBy = from;
      hurtCreature(creature, damage, effect, direction, 1);
      curseIfDemon(NET.others.get(from)?.uid, creature);
    }
  }
  if (message.k === 'hits' && Array.isArray(message.l)) {
    const byId = new Map(E.mobs.map((creature) => [creature.id, creature]));
    const damage = clamp(+message.d || 0, 0, hardestHit(from));
    const effect = typeof message.f === 'string' ? message.f : null;
    for (const row of message.l.slice(0, 40)) {
      const creature = isNumberList(row) && row.length === 3 ? byId.get(row[0]) : null;
      if (creature && !creature.gone && !(creature.owner && creature.owner === NET.others.get(from)?.uid)) {
        const direction = new THREE.Vector3(clamp(row[1], -1, 1), 0, clamp(row[2], -1, 1));
        creature.hitBy = from;
        hurtCreature(creature, damage, effect, direction, 1);
        curseIfDemon(NET.others.get(from)?.uid, creature);
      }
    }
  }
  if (message.k === 'strike' && NET.others.get(from) && NET.others.get(from).mode !== 'spectator') {
    const { uid, p, name } = NET.others.get(from);
    strikeForPlayer({ id: from, uid, p, name }, message.p, +message.d || 0, message.f);
  }
  if (message.k === 'rise' && G.mode !== 'adventure' && NET.others.get(from)) {
    raiseForFriend(message, NET.others.get(from).p, NET.others.get(from).uid);
  }
  handlePlantRequest(from, message);
  if (SNOW_REQUESTS.includes(message.k)) {
    handleSnowRequest(from, message);
  }
  if (SINGULARITY_REQUESTS.includes(message.k)) {
    handleSingularityRequest(from, message, role);
  }
  if (ALCHEMY_REQUESTS.includes(message.k)) {
    handleAlchemyRequest(from, message, role);
  }
  if (CHEST_REQUESTS.includes(message.k)) {
    handleChestRequest(from, message);
  }
  if (COPY_REQUESTS.includes(message.k)) {
    handleCopyRequest(from, message);
  }
  if (STORM_REQUESTS.includes(message.k)) {
    handleStormRequest(from, message);
  }
  if (NATIVE_REQUESTS.includes(message.k)) {
    handleNativeRequest(from, message, role);
  }
  if (GEAR_REQUESTS.includes(message.k)) {
    handleGearRequest(from, message);
  }
  if (SHADOW_REQUESTS.includes(message.k)) {
    handleShadowRequest(from, message, role, hardestHit(from));
  }
  if (['grow', 'unmoss', 'raise', 'task'].includes(message.k)) {
    handleGloomroot(from, message, role);
  }
  if (
    message.k === 'egg' &&
    CREATURES[message.m] &&
    !CREATURES[message.m].owned &&
    isNumberList(message.p) &&
    message.p.length === 3
  ) {
    spawnCreature(message.m, ...message.p, message.l && message.m === 'dummy' ? { life: 120 } : {});
  }
  if (message.k === 'bomb' && isNumberList(message.p)) {
    explode(new THREE.Vector3(...message.p), 4.5, clamp(+message.d || 0, 0, 20));
  }
  const isBoss = RANK[role] >= 2;
  const sender = NET.others.get(from);
  const isAllowed = isBoss || (role === 'member' && G.allow[from]);
  // In your own dimension everything you type happens, as long as it stays in there.
  const isOwnPlace = () =>
    !!sender &&
    mayRuleHere({ ...sender, role }) &&
    isLocalCommand(normalize(String(message.t).slice(0, 200)));
  if (message.k === 'cmd' && (isAllowed || isOwnPlace())) {
    if (!sender) {
      return;
    }
    const text = normalize(String(message.t).slice(0, 200));
    const speaker = { id: from, uid: sender.uid, p: sender.p, yaw: sender.yaw, role };
    const reply = isAbilityCommand(text)
      ? runAbilityCommand(text, speaker)
      : onBehalfOf(sender.uid, () => runWorldCommand(String(message.t), text, speaker));
    netSend({ k: 'tell', to: from, t: reply ?? 'I didn\u2019t understand that. Type help for ideas.' });
  }
  // Only players who are here, so never the host.
  const aboutPlayer = NET.others.has(message.id);
  if (message.k === 'rank' && aboutPlayer) {
    const refusal = rankRefusal(role, G.roles[message.id] || 'member', message.r);
    if (refusal) {
      netSend({ k: 'tell', to: from, t: refusal });
    } else {
      G.roles[message.id] = message.r;
      broadcastRoles();
    }
  }
  if (message.k === 'allow' && isBoss && aboutPlayer) {
    G.allow[message.id] = !!message.v;
    broadcastRoles();
  }
}

export function handleMessage(from, message) {
  if (isOut(from)) {
    return;
  }
  const fromHost = from === NET.hostId && NET.client;
  const role = fromHost ? 'headmaster' : G.roles[from] || newcomerRank(from);
  const mayBuild = RANK[role] > 0;
  if (message.k === 'hello' && NET.hosting) {
    if (mayEnter(G.world, message.u, accountOf(from))) {
      sendWorldTo(from);
    }
    return;
  }
  if (message.to && message.to !== NET.me) {
    return;
  }
  // Everybody may write and talk, whatever their rank, servants of the moss too.
  if (message.k === 'chat') {
    receiveChat(from, message);
    return;
  }
  if (message.k === 'voice') {
    receiveVoice(from, message);
    return;
  }
  // Between a living suit and its wearer. Both only ever act for themselves.
  if (message.k === 'wear' || message.k === 'steer') {
    if (message.to === NET.me) {
      (message.k === 'wear' ? handleWear : handleSteer)(from, message);
    }
    return;
  }
  // Visitors have powers too.
  if (message.k === 'mine' && NET.hosting && NET.others.has(from)) {
    checkPowers(NET.others.get(from), message.l);
    return;
  }
  if (NET.hosting && ['snared', 'turned'].includes(message.k)) {
    handleMossReport(from, message);
    return;
  }
  // So can visitors be Demons, who are knocked out like everybody else, and everybody answers their own contracts.
  if (['undemon', 'signed'].includes(message.k) && NET.hosting) {
    handleSingularityRequest(from, message, role);
    return;
  }
  if (NET.hosting && isTurned(from)) {
    // A servant of the moss can only watch.
    return;
  }
  // Visitors can be invited to a private dimension too.
  if (NET.hosting && ['pocket', 'letin'].includes(message.k)) {
    handlePocketRequest(from, message, role);
    return;
  }
  if (NET.hosting && message.k === 'immune') {
    if (role !== 'visitor') {
      handleImmuneRequest(from, message);
    }
    return;
  }
  if (NET.hosting && handleStealAnswer(from, message)) {
    return;
  }
  if (fromHost) {
    handleHostMessage(message);
  }
  handleSharedMessage(from, message, mayBuild, fromHost);
  if (!NET.hosting || !mayBuild) {
    return;
  }
  handleClientRequest(from, message, role);
}
