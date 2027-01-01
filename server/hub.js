/*
 * The hub: live connections, rooms and online saves at the game's own web address.
 *
 * What: does what the Claude page's room, db and user services do for the game (src/js/net/cloud.js is the
 *   other end), and adds links, public worlds and blocking. server/rules.js decides who may do what.
 * How: every open page has one WebSocket. The first message is { t: 'hi', secret, tab }. The secret stays in
 *   that browser. It is either the key of somebody who logged in (server/accounts.js), or the account is a hash of
 *   it, so nobody can pretend to be somebody else. A peer id is
 *   "<account>.<tab>". After that a message is a list of actions:
 *     ['lobby', presence]        what this page shows in the lobby. Others see it only when visible() says so.
 *     ['join', room, key]        open or enter a room. The first one in has to be the page that runs the world.
 *     ['here', room, presence]   where the player is            ['leave', room]
 *     ['say', room, data]        a game message for everybody in the room, or only for data.to
 *     ['ask', number, what, ...] a question; the answer is ['answer', number, result] or ['no', number, error].
 *                                `what` is one of ASKS below
 *     ['bye']                    the page is closing
 *   and the hub sends 'welcome', 'lobby', 'peers', 'gone', 'say', 'voice', 'out' and 'guests' (see src/js/net/cloud.js).
 *   Friends, group chats and mail have messages of their own: server/friends.js.
 *   Documents work as in src/js/net/online.js: worlds/, away/ and runs/. own/<account>/ holds the whole worlds of
 *   somebody with an account, with their own things in it, and nobody else can read it (src/js/net/own-worlds.js).
 *   When a connection breaks, its messages are kept for GRACE_MS. A page that is back by then missed nothing.
 * Exports: Hub.
 * Careful: everything that arrives was written by a stranger. Who is who comes from the connection only, never
 *   from the message. Whoever is connected lives in memory; a new version of the hub starts empty and pages
 *   connect and join again by themselves.
 */
import { DurableObject } from 'cloudflare:workers';
import { Accounts } from './accounts.js';
import { Friends } from './friends.js';
import { Rules } from './rules.js';

const GRACE_MS = 8000;
const HI_MS = 10000;
const MAX_KEPT = 1500;
const MAX_FRAME = 1_200_000;
const MAX_DOC = 256 * 1024;
const MAX_ACCOUNT_BYTES = 60e6;
const MAX_ALL_BYTES = 4e9; // The free plan stores 5 GB.
const MAX_ROOM = 40;
const MAX_CONNECTIONS = 600;
const MAX_PER_ACCOUNT = 6;
const LEASE_MS = 10000;
/** Worlds that one account may keep online, deleted ones too. */
const MAX_OWN = 500;
/** Allowance of actions: so many each second, and so many saved up. */
const RATE = 90;
const BURST = 2500;
/** Wrong links before a page has to wait. */
const MAX_WRONG = 15;
const WRONG_MS = 600000;

const ID = /^[\w-]{1,40}$/;
const isObject = (value) => !!value && typeof value === 'object' && !Array.isArray(value);

async function accountFor(secret) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('no-limit-craft ' + secret));
  const text = btoa(String.fromCharCode(...new Uint8Array(hash).subarray(0, 15)));
  return 'p' + text.replaceAll('+', '-').replaceAll('/', '_');
}

/** What a document path is about: { root, account, key, card } or null. */
function readPath(path) {
  const parts = String(path).split('/');
  if (!parts.every((part) => /^[\w~-]{1,160}$/.test(part))) {
    return null;
  }
  const [root, account, list, id, pieces] = parts;
  if (root === 'runs' && parts.length === 2) {
    return { root, key: account };
  }
  const isCard = parts.length === 4;
  if (list !== 'list' || !(isCard || (parts.length === 6 && pieces === 'pieces'))) {
    return null;
  }
  if (root === 'worlds' && ID.test(id)) {
    return { root, account, id, key: `${account}~${id}`, card: isCard };
  }
  return root === 'away' || root === 'own' ? { root, account, key: id, card: isCard } : null;
}

/** Where a visitor comes from. A home has a whole block of the long new addresses, so only its start counts. */
function addressOf(request) {
  const address = request.headers.get('cf-connecting-ip') || 'unknown';
  return address.includes(':') ? address.split(':').slice(0, 4).join(':') : address;
}

export class Hub extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.rules = new Rules(this.sql);
    this.accounts = new Accounts(this.sql);
    this.sql.exec(
      'CREATE TABLE IF NOT EXISTS doc (path TEXT PRIMARY KEY, account TEXT, body TEXT, size INT)',
    );
    this.sql.exec('CREATE TABLE IF NOT EXISTS used (account TEXT PRIMARY KEY, bytes INT)');
    /** peer id -> { id, account, socket, lobby, rooms, sees, kept, timer, budget, at } */
    this.peers = new Map();
    this.friends = new Friends(this.sql, this.accounts, {
      tell: (account, message) =>
        this.pagesOf(account)
          .filter((peer) => peer.social)
          .forEach((peer) => this.send(peer, message)),
      isOnline: (account) => this.pagesOf(account).length > 0,
      invite: (owner, id, account, name) => {
        const key = this.rules.invite(owner, id, account, name);
        this.accessChanged(key);
        return key;
      },
    });
    /** room name -> { key, members: Map(peer id -> presence) } */
    this.rooms = new Map();
    this.leases = new Map();
    this.wrong = new Map();
    this.sockets = 0;
  }

  fetch(request) {
    if (this.sockets >= MAX_CONNECTIONS) {
      return new Response('Full.', { status: 503 });
    }
    const { 0: theirs, 1: socket } = new WebSocketPair();
    socket.accept();
    this.sockets++;
    const address = addressOf(request);
    let peer = null;
    let work = Promise.resolve();
    const tooLate = setTimeout(() => peer || socket.close(4001, 'no hi'), HI_MS);
    const receive = async (text) => {
      if (typeof text !== 'string' || text.length > MAX_FRAME) {
        socket.close(4002, 'bad message');
        return;
      }
      const message = JSON.parse(text);
      if (!peer) {
        peer = await this.welcome(socket, message, address);
        return;
      }
      if (peer.socket === socket && Array.isArray(message)) {
        this.act(peer, message);
      }
    };
    socket.addEventListener('message', ({ data }) => {
      work = work.then(() => receive(data)).catch(() => socket.close(4002, 'bad message'));
    });
    let over = false;
    const close = () => {
      if (over) {
        return;
      }
      over = true;
      this.sockets--;
      clearTimeout(tooLate);
      work.then(() => peer?.socket === socket && this.lose(peer));
    };
    socket.addEventListener('close', close);
    socket.addEventListener('error', close);
    return new Response(null, { status: 101, webSocket: theirs });
  }

  // ---- coming and going ----

  async welcome(socket, { t, secret, tab } = {}, address) {
    if (t !== 'hi' || !/^[\w-]{20,80}$/.test(secret) || !/^[a-z0-9]{6,20}$/.test(tab)) {
      socket.close(4001, 'no hi');
      return null;
    }
    const loggedIn = this.accounts.accountOf(secret);
    const account = loggedIn || (await accountFor(secret));
    if (!loggedIn && this.accounts.person(account)) {
      // The key from before they signed up. Only the ones from logging in count now.
      socket.close(4005, 'log in');
      return null;
    }
    const id = `${account}.${tab}`;
    let peer = this.peers.get(id);
    const known = !!peer;
    if (peer) {
      clearTimeout(peer.timer);
      if (peer.socket) {
        const old = peer.socket;
        peer.socket = null;
        old.close(4003, 'opened again');
      }
    } else {
      if (this.pagesOf(account).length >= MAX_PER_ACCOUNT) {
        socket.close(4004, 'too many tabs');
        return null;
      }
      peer = { id, account, lobby: {}, rooms: new Set(), sees: new Set(), kept: [], budget: BURST, at: 0 };
      peer.at = Date.now();
      this.peers.set(id, peer);
    }
    Object.assign(peer, { socket, secret, address });
    this.send(peer, ['welcome', id, account, known, loggedIn ? this.accounts.person(account).name : null]);
    const { kept } = peer;
    peer.kept = [];
    kept.forEach((message) => this.send(peer, message));
    if (!known) {
      this.showLobby([peer.id]);
      if (loggedIn && this.pagesOf(account).length === 1) {
        this.friends.cameOrWent(account, true);
      }
    }
    return peer;
  }

  pagesOf(account) {
    return [...this.peers.values()].filter((peer) => peer.account === account);
  }

  send(peer, message) {
    if (peer.socket) {
      try {
        peer.socket.send(JSON.stringify(message));
        return;
      } catch (error) {
        // The connection just broke; close() follows.
      }
    }
    if (peer.kept.length < MAX_KEPT) {
      peer.kept.push(message);
    } else {
      this.remove(peer);
    }
  }

  lose(peer) {
    peer.socket = null;
    clearTimeout(peer.timer);
    peer.timer = setTimeout(() => this.remove(peer), GRACE_MS);
  }

  remove(peer) {
    if (this.peers.get(peer.id) !== peer) {
      return;
    }
    clearTimeout(peer.timer);
    this.peers.delete(peer.id);
    [...peer.rooms].forEach((name) => this.leave(peer, name));
    for (const other of this.peers.values()) {
      if (other.sees.delete(peer.id)) {
        this.send(other, ['lobby', [], [peer.id]]);
      }
    }
    peer.socket?.close(1000, 'bye');
    if (!this.pagesOf(peer.account).length && this.accounts.person(peer.account)) {
      this.friends.cameOrWent(peer.account, false);
    }
  }

  // ---- the lobby ----

  /** Does this page get to know about that one? */
  visible(viewer, subject) {
    if (viewer.account === subject.account) {
      return true;
    }
    for (const name of subject.rooms) {
      if (viewer.rooms.has(name)) {
        return true;
      }
    }
    const keys = [subject.lobby.h?.k, subject.lobby.want?.k].filter((key) => typeof key === 'string');
    return keys.some(
      (key) => this.rules.mayEnter(viewer.account, key) && this.rules.mayEnter(subject.account, key),
    );
  }

  /** Tell everybody what changed about these pages, and these pages about everybody. */
  showLobby(ids) {
    const all = [...this.peers.values()];
    const changed = new Set(ids);
    for (const viewer of all) {
      const shown = [];
      const gone = [];
      for (const subject of changed.has(viewer.id) ? all : ids.map((id) => this.peers.get(id))) {
        if (!subject || subject === viewer) {
          continue;
        }
        const saw = viewer.sees.has(subject.id);
        if (this.visible(viewer, subject)) {
          if (!saw || changed.has(subject.id)) {
            shown.push([subject.id, subject.account, subject.lobby]);
          }
          viewer.sees.add(subject.id);
        } else if (saw) {
          viewer.sees.delete(subject.id);
          gone.push(subject.id);
        }
      }
      if (shown.length || gone.length) {
        this.send(viewer, ['lobby', shown, gone]);
      }
    }
  }

  /** Who may see whom depends on who is invited, so look again at everybody this world is about. */
  accessChanged(key) {
    const guests = this.rules.guests(key);
    const about = [];
    for (const peer of this.peers.values()) {
      const runs = peer.lobby.h?.k === key;
      if (runs || peer.lobby.want?.k === key) {
        about.push(peer.id);
      }
      if (runs || key.startsWith(peer.account + '~')) {
        this.send(peer, ['guests', key, guests]);
      }
    }
    this.showLobby(about);
    for (const [name, room] of this.rooms) {
      if (room.key === key) {
        for (const member of [...room.members.keys()].map((id) => this.peers.get(id)).filter(Boolean)) {
          this.send(member, ['voice', name, this.mayTalk(member, room)]);
        }
      }
    }
  }

  // ---- rooms ----

  runner(key) {
    const run = this.read(`runs/${key}`)?.p;
    return run ? this.peers.get(run) || null : null;
  }

  ownerIsIn(key) {
    const runner = this.runner(key);
    return !!runner && key.startsWith(runner.account + '~') && runner.lobby.h?.k === key;
  }

  join(peer, name, key) {
    const refuse = () => this.send(peer, ['out', name, 'refused']);
    if (typeof name !== 'string' || !/^ww-[a-z0-9]{3,16}$/.test(name) || peer.rooms.has(name)) {
      return;
    }
    let room = this.rooms.get(name);
    if (!room) {
      if (typeof key !== 'string' || this.runner(key) !== peer || peer.rooms.size >= 2) {
        refuse();
        return;
      }
      room = { key, host: peer.id, members: new Map() };
      this.rooms.set(name, room);
    } else {
      const ownerHosts = room.key.startsWith(room.host.split('.')[0] + '~');
      const allowed = ownerHosts
        ? this.rules.mayEnter(peer.account, room.key)
        : this.rules.standing(peer.account, room.key) >= 0;
      if (!allowed || !room.members.has(room.host) || room.members.size >= MAX_ROOM || peer.rooms.size >= 2) {
        refuse();
        return;
      }
    }
    room.members.set(peer.id, {});
    peer.rooms.add(name);
    const list = [...room.members].map(([id, presence]) => [id, presence]);
    this.send(peer, ['peers', name, list, true]);
    this.send(peer, ['voice', name, this.mayTalk(peer, room)]);
    this.toRoom(room, ['peers', name, [[peer.id, {}]]], peer.id);
    this.showLobby([...room.members.keys()]);
  }

  /** Voice chat (src/js/net/voice.js) is only for invited players, and off while strangers can come in. */
  mayTalk(peer, { key }) {
    return !this.rules.world(key)?.pub && this.rules.mayEnter(peer.account, key);
  }

  toRoom(room, message, except) {
    for (const id of room.members.keys()) {
      const member = id !== except && this.peers.get(id);
      if (member) {
        this.send(member, message);
      }
    }
  }

  leave(peer, name) {
    const room = this.rooms.get(name);
    peer.rooms.delete(name);
    if (!room?.members.delete(peer.id)) {
      return;
    }
    if (!room.members.size) {
      this.rooms.delete(name);
    }
    this.toRoom(room, ['gone', name, peer.id]);
    if (this.peers.has(peer.id)) {
      this.showLobby([peer.id]);
    }
  }

  // ---- what a page sends ----

  act(peer, actions) {
    const now = Date.now();
    peer.budget = Math.min(BURST, peer.budget + ((now - peer.at) / 1000) * RATE) - actions.length;
    peer.at = now;
    if (peer.budget < 0) {
      this.remove(peer);
      return;
    }
    for (const action of actions) {
      if (!Array.isArray(action)) {
        continue;
      }
      const [kind, name, data] = action;
      const room = peer.rooms.has(name) ? this.rooms.get(name) : null;
      if (kind === 'say' && room && isObject(data)) {
        if (data.k === 'voice' && !this.mayTalk(peer, room)) {
          continue;
        }
        const message = ['say', name, peer.id, data];
        if (typeof data.to === 'string') {
          const to = room.members.has(data.to) && this.peers.get(data.to);
          if (to && to !== peer) {
            this.send(to, message);
          }
        } else {
          this.toRoom(room, message, peer.id);
        }
      } else if (kind === 'here' && room && isObject(data)) {
        const presence = this.merged(room.members.get(peer.id), data);
        room.members.set(peer.id, presence);
        this.toRoom(room, ['peers', name, [[peer.id, presence]]], peer.id);
      } else if (kind === 'lobby' && isObject(name)) {
        peer.lobby = this.merged(peer.lobby, name);
        this.showLobby([peer.id]);
      } else if (kind === 'join') {
        this.join(peer, name, data);
      } else if (kind === 'leave') {
        this.leave(peer, name);
      } else if (kind === 'ask') {
        this.answer(peer, action);
      } else if (kind === 'bye') {
        this.remove(peer);
        return;
      }
    }
  }

  /** Fields are merged, and null removes one. Too big a presence is not taken over. */
  merged(before, data) {
    const after = Object.fromEntries(
      Object.entries({ ...before, ...data }).filter(([, value]) => value !== null),
    );
    return JSON.stringify(after).length > 16000 ? before : after;
  }

  answer(peer, [, number, what, ...rest]) {
    try {
      if (!Object.hasOwn(ASKS, what)) {
        throw new Error('invalid_argument');
      }
      const result = this.ctx.storage.transactionSync(() => ASKS[what].call(this, peer, ...rest));
      this.send(peer, ['answer', number, result ?? null]);
    } catch (error) {
      const known = /^[a-z_]{3,30}$/.test(error.message);
      if (!known) {
        console.error(what, error);
      }
      this.send(peer, ['no', number, known ? error.message : 'unavailable']);
    }
  }

  // ---- documents ----

  read(path) {
    const [row] = this.sql.exec('SELECT body FROM doc WHERE path = ?', path).toArray();
    return row ? JSON.parse(row.body) : null;
  }

  usedBy(account) {
    return this.sql.exec('SELECT bytes FROM used WHERE account = ?', account).toArray()[0]?.bytes || 0;
  }

  write(path, account, value) {
    const [old] = this.sql.exec('SELECT account, size FROM doc WHERE path = ?', path).toArray();
    const body = value === null ? '' : JSON.stringify(value);
    if (body.length > MAX_DOC) {
      throw new Error('invalid_argument');
    }
    const more = body.length - (old?.size || 0);
    if (more > 0) {
      if (this.usedBy(account) + more > MAX_ACCOUNT_BYTES || this.sql.databaseSize > MAX_ALL_BYTES) {
        throw new Error('quota_exceeded');
      }
    }
    if (value === null) {
      this.sql.exec('DELETE FROM doc WHERE path = ?', path);
    } else {
      this.sql.exec('INSERT OR REPLACE INTO doc VALUES (?, ?, ?, ?)', path, account, body, body.length);
    }
    this.sql.exec(
      'INSERT INTO used VALUES (?1, ?2) ON CONFLICT (account) DO UPDATE SET bytes = MAX(0, bytes + ?2)',
      ...[account, more],
    );
  }

  /** The page that runs a world now, when this one may not push it aside. Only a higher standing may. */
  runnerInTheWay(peer, key) {
    const runner = this.runner(key);
    return (
      !!runner &&
      runner.account !== peer.account &&
      this.rules.standing(runner.account, key) >= this.rules.standing(peer.account, key)
    );
  }

  mayRead(account, { root, account: whose, key }) {
    if (root === 'own') {
      return whose === account;
    }
    return root === 'runs' || whose !== account ? this.rules.mayEnter(account, key) : true;
  }

  checkWrite(peer, { root, account, key, card }) {
    if (root === 'own') {
      // Cards only change through saveOwn(), which looks at the version.
      if (account !== peer.account || card || !this.accounts.person(account)) {
        throw new Error('permission_denied');
      }
      return;
    }
    const allowed =
      root === 'runs'
        ? this.rules.standing(peer.account, key) >= 0 && !this.runnerInTheWay(peer, key)
        : account === peer.account && (root === 'worlds' || this.rules.standing(account, key) >= 1);
    if (!allowed) {
      throw new Error('permission_denied');
    }
  }

  /** The key of this player's own world, from its id. */
  own(peer, id, name, nickname) {
    if (!ID.test(id)) {
      throw new Error('invalid_argument');
    }
    return this.rules.ownWorld(peer.account, String(id), name, nickname);
  }

  /** Delete every document whose path starts with prefix, except those that start with `keep`. */
  dropDocs(prefix, keep = null) {
    const rows = this.sql
      .exec('SELECT path, account FROM doc WHERE path >= ? AND path < ?', prefix, prefix + '\uffff')
      .toArray();
    rows
      .filter(({ path }) => keep === null || !path.startsWith(keep))
      .forEach(({ path, account }) => this.write(path, account, null));
  }
}

function pathOrFail(path) {
  const about = readPath(path);
  if (!about) {
    throw new Error('invalid_argument');
  }
  return about;
}

/** Questions a page may ask. `this` is the hub. */
const ASKS = {
  get(peer, path) {
    const about = pathOrFail(path);
    if (!this.mayRead(peer.account, about)) {
      // As if it did not exist, so that nobody can find out which worlds there are.
      return null;
    }
    const found = this.read(path);
    // Who is invited is decided here, not by what the owner's page wrote.
    return found && about.root === 'worlds' && about.card
      ? { ...found, g: this.rules.guests(about.key) }
      : found;
  },
  set(peer, path, value) {
    const about = pathOrFail(path);
    if (!isObject(value)) {
      throw new Error('invalid_argument');
    }
    if (about.root === 'worlds') {
      if (about.account !== peer.account) {
        throw new Error('permission_denied');
      }
      this.own(peer, about.id, about.card ? value.n : '', value.w);
    }
    this.checkWrite(peer, about);
    if (about.root === 'runs') {
      if (value.p !== '' && value.p !== peer.id) {
        throw new Error('permission_denied');
      }
      this.write(path, about.key.split('~')[0], { p: value.p });
      return;
    }
    this.write(path, peer.account, value);
  },
  update(peer, path, value) {
    const about = pathOrFail(path);
    this.checkWrite(peer, about);
    const before = this.read(path);
    if (!before || !isObject(value) || about.root === 'runs') {
      throw new Error('invalid_argument');
    }
    this.write(path, peer.account, { ...before, ...value });
  },
  delete(peer, path) {
    const about = pathOrFail(path);
    if (about.root === 'runs' || about.root === 'own' || about.account !== peer.account) {
      throw new Error('permission_denied');
    }
    this.write(path, peer.account, null);
  },
  /** For a moment, only this page may change who runs the world. */
  acquire(peer, path, { ttlMs } = {}) {
    const about = pathOrFail(path);
    if (about.root !== 'runs' || this.rules.standing(peer.account, about.key) < 0) {
      throw new Error('permission_denied');
    }
    const now = Date.now();
    const lease = this.leases.get(path);
    const taken = lease && lease.until > now && lease.holder !== peer.id;
    if (taken || this.runnerInTheWay(peer, about.key)) {
      return { acquired: false };
    }
    if (this.leases.size > 5000) {
      this.leases.clear();
    }
    this.leases.set(path, { holder: peer.id, until: now + Math.min(+ttlMs || 0, LEASE_MS) });
    return { acquired: true };
  },

  // Accounts.
  signUp(peer, name, password, player) {
    return this.accounts.signUp(peer.account, peer.address, name, password, player);
  },
  logIn(peer, name, password) {
    const answer = this.accounts.logIn(peer.address, name, password);
    if (!this.accounts.person(peer.account)) {
      // Worlds they came into in this browser before logging in.
      this.rules.passOnGuests(peer.account, answer.account);
    }
    return answer;
  },
  logOut(peer) {
    this.accounts.logOut(peer.secret);
  },

  /** Friends, group chats and mail: server/friends.js. */
  social(peer, what, ...rest) {
    if (!this.accounts.person(peer.account)) {
      throw new Error('permission_denied');
    }
    peer.social ||= what === 'load';
    return this.friends.ask(peer.account, what, ...rest);
  },

  // The worlds of an account, whole and private.
  /** Every card: [{ id, v version, ... }], see src/js/net/own-worlds.js. */
  ownWorlds(peer) {
    const start = `own/${peer.account}/list/`;
    return this.sql
      .exec(
        `SELECT path, body FROM doc WHERE path >= ? AND path < ? AND path NOT LIKE '%/pieces/%'`,
        ...[start, start + '\uffff'],
      )
      .toArray()
      .map(({ path, body }) => ({ ...JSON.parse(body), id: path.slice(start.length) }));
  },
  /** Write a card, if the one there still has version `base` (0 when there is none). Answers with the new version. */
  saveOwn(peer, id, card, base) {
    if (!ID.test(id) || !isObject(card)) {
      throw new Error('invalid_argument');
    }
    if (!this.accounts.person(peer.account)) {
      throw new Error('permission_denied');
    }
    const start = `own/${peer.account}/list/`;
    const before = this.read(start + id);
    if ((before?.v || 0) !== base) {
      throw new Error('changed');
    }
    if (!before && ASKS.ownWorlds.call(this, peer).length >= MAX_OWN) {
      throw new Error('quota_exceeded');
    }
    const v = base + 1;
    this.write(start + id, peer.account, { ...card, v });
    this.dropDocs(`${start}${id}/pieces/`, `${start}${id}/pieces/${card.s || '-'}-`);
    return v;
  },

  // The owner's side.
  settings(peer, id, name, nickname) {
    return this.rules.settings(this.own(peer, id, name, nickname));
  },
  access(peer, id, access) {
    const key = this.own(peer, id);
    this.rules.setAccess(key, isObject(access) ? access : {});
    this.accessChanged(key);
    return this.rules.settings(key);
  },
  makeLink(peer, id, link) {
    const key = this.own(peer, id);
    const code = this.rules.makeLink(key, isObject(link) ? link : {});
    return { ...this.rules.settings(key), code };
  },
  dropLink(peer, id, code) {
    const key = this.own(peer, id);
    this.rules.dropLink(key, code);
    return this.rules.settings(key);
  },
  changeGuest(peer, id, account, may) {
    const key = this.own(peer, id);
    this.rules.changeGuest(key, String(account), isObject(may) ? may : {});
    this.accessChanged(key);
    return this.rules.settings(key);
  },
  block(peer, id, account) {
    const key = this.own(peer, id);
    if (String(account) === peer.account) {
      throw new Error('invalid_argument');
    }
    this.rules.block(key, String(account));
    for (const other of [...this.peers.values()].filter(({ account: whose }) => whose === account)) {
      for (const name of [...other.rooms]) {
        if (this.rooms.get(name)?.key === key) {
          this.leave(other, name);
          this.send(other, ['out', name, 'blocked']);
        }
      }
    }
    this.accessChanged(key);
    return this.rules.settings(key);
  },
  unblock(peer, id, account) {
    const key = this.own(peer, id);
    this.rules.unblock(key, String(account));
    return this.rules.settings(key);
  },
  forget(peer, id) {
    const key = this.own(peer, id);
    this.dropDocs(`worlds/${peer.account}/list/${id}/`);
    this.write(`worlds/${peer.account}/list/${id}`, peer.account, null);
    this.write(`runs/${key}`, peer.account, null);
    this.rules.forget(key);
    this.accessChanged(key);
  },

  // The friend's side.
  enter(peer, wish, nickname) {
    const now = Date.now();
    const wrong = this.wrong.get(peer.account);
    if (wrong && wrong.until > now && wrong.count >= MAX_WRONG) {
      throw new Error('too_many');
    }
    const { error, key, invite } = this.rules.enter(peer.account, isObject(wish) ? wish : {}, nickname);
    if (error) {
      if (error === 'no_link') {
        const count = wrong && wrong.until > now ? wrong.count + 1 : 1;
        if (this.wrong.size > 5000) {
          this.wrong.clear();
        }
        this.wrong.set(peer.account, { count, until: now + WRONG_MS });
      }
      throw new Error(error);
    }
    this.accessChanged(key);
    // This page may now see who is playing there.
    this.showLobby([peer.id]);
    return { ...invite, standing: this.rules.standing(peer.account, key), owner: this.ownerIsIn(key) };
  },
  list() {
    const count = (key) =>
      [...this.rooms.values()]
        .filter((room) => room.key === key)
        .reduce((n, room) => n + room.members.size, 0);
    return this.rules.listed((key) => this.ownerIsIn(key), count).map(({ key, ...world }) => world);
  },
};
