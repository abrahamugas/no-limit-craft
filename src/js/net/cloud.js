/*
 * The line to the game's own server (server/hub.js).
 *
 * What: gives the game the same `room`, `db` and `user` services as the Claude page does, plus `worlds`.
 * How: the server marks its page with <meta name="game-server">. The first service that is asked for opens one
 *   WebSocket for everything. Actions are collected for up to FLUSH_MS and sent as one message, because the
 *   free plan counts messages. When the line breaks it is opened again by itself, and rooms are entered again:
 *     known to the server     it kept what we missed, and nobody noticed
 *     not known (restarted)   rooms are joined anew; whoever doesn't come back in REJOIN_MS counts as gone
 *     away for LOST_MS        everybody else counts as gone, which sends a visitor back to the menu
 *   Who we are is a secret kept in this browser (KEY). The server only ever tells others a hash of it. Logging in
 *   replaces it with the key of an account (net/account.js), and takes effect when the page is loaded again.
 * Exports: isCloud, cloudService, keepKey.
 * Careful: this file must not import the game, so that core/service.js can use it from everywhere.
 *   `worlds` answers with an Error whose message says what went wrong: no_link, no_world, blocked, full,
 *   too_many, quota_exceeded or unavailable.
 */
const KEY = 'no-limit-craft-key';
const FLUSH_MS = 90;
const ANSWER_MS = 20000;
const REJOIN_MS = 10000;
const LOST_MS = 25000;
const MAX_WAITING = 3000;
/** The server closes with this code when the key belongs to an account but is not one from logging in. */
const OLD_KEY = 4005;

const address = document.querySelector('meta[name="game-server"]')?.content;
export const isCloud = !!address;

const randomText = (bytes) =>
  [...crypto.getRandomValues(new Uint8Array(bytes))]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');

function mySecret() {
  try {
    let secret = localStorage.getItem(KEY);
    if (!secret) {
      secret = randomText(24);
      localStorage.setItem(KEY, secret);
    }
    return secret;
  } catch (error) {
    return randomText(24); // No storage: somebody new on every visit.
  }
}

/** The key for the next time the page is loaded. Without one it starts as somebody new. */
export function keepKey(key) {
  if (key) {
    localStorage.setItem(KEY, key);
  } else {
    localStorage.removeItem(KEY);
  }
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const withoutNull = (fields) =>
  Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== null));

const line = {
  socket: null,
  open: false,
  me: null, // our peer id
  account: null,
  tab: randomText(8),
  secret: '',
  name: null, // the user name, when logged in
  waiting: [], // actions not sent yet
  lastFlush: 0,
  flushTimer: 0,
  tries: 0,
  lostTimer: 0,
  asks: new Map(), // number -> { resolve, reject, timer }
  asked: 0,
  ready: null,
  gotReady: null,
};

// ---- sending ----

function flush() {
  clearTimeout(line.flushTimer);
  line.flushTimer = 0;
  if (line.open && line.waiting.length) {
    line.lastFlush = performance.now();
    line.socket.send(JSON.stringify(line.waiting));
    line.waiting = [];
  }
}

function act(...action) {
  if (line.waiting.length >= MAX_WAITING) {
    line.waiting.shift();
  }
  line.waiting.push(action);
  if (line.open && !line.flushTimer) {
    line.flushTimer = setTimeout(flush, Math.max(0, FLUSH_MS - (performance.now() - line.lastFlush)));
  }
}

/** A newer presence replaces one that is still waiting. */
function actLatest(kind, ...rest) {
  const isOlder = (action) => action[0] === kind && (kind === 'lobby' || action[1] === rest[0]);
  line.waiting = line.waiting.filter((action) => !isOlder(action));
  act(kind, ...rest);
}

function fail(code) {
  return Object.assign(new Error(code), { code });
}

async function ask(what, ...rest) {
  await connect();
  return new Promise((resolve, reject) => {
    const number = ++line.asked;
    const timer = setTimeout(() => {
      line.asks.delete(number);
      reject(fail('unavailable'));
    }, ANSWER_MS);
    line.asks.set(number, { resolve, reject, timer });
    act('ask', number, what, ...rest);
  });
}

// ---- rooms ----

/** Everybody in the lobby that the server lets us see: peer id -> { by, presence }. */
const seen = new Map();
const lobbyHandlers = new Set();
let lobbyPresence = {};
const rooms = new Map();
const guestHandlers = new Set();
/** kind of message -> handler, for what net/friends.js listens to. */
const newsHandlers = new Map();
const anewHandlers = new Set();

const tellLobby = () => {
  const change = { peers: lobby.peers(), left: [] };
  lobbyHandlers.forEach((handler) => handler(change));
};

const lobby = {
  peers: () => [
    { peer: line.me, sameTab: true, isMe: true, by: line.account, presence: lobbyPresence },
    ...[...seen].map(([peer, { by, presence }]) => ({
      ...{ peer, by, presence },
      sameTab: false,
      isMe: by === line.account,
    })),
  ],
  onPeers(handler) {
    lobbyHandlers.add(handler);
    queueMicrotask(tellLobby);
    return () => lobbyHandlers.delete(handler);
  },
  async presence(fields) {
    const after = withoutNull({ ...lobbyPresence, ...fields });
    if (!same(after, lobbyPresence)) {
      // The server merges too, so fields that went have to be named.
      const gone = Object.fromEntries(Object.keys(lobbyPresence).map((key) => [key, null]));
      lobbyPresence = after;
      actLatest('lobby', { ...gone, h: null, want: null, ...after });
      queueMicrotask(tellLobby);
    }
  },
  /** key is the world of the room; the server checks who may be in it. */
  join(name, key) {
    const room = makeRoom(name, key);
    rooms.set(name, room);
    act('join', name, key);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => room.refuse(), ANSWER_MS);
      room.entered = () => {
        clearTimeout(timer);
        room.entered = null;
        resolve(room.face);
      };
      room.refuse = () => {
        clearTimeout(timer);
        room.entered = null;
        rooms.delete(name);
        act('leave', name);
        reject(fail('refused'));
      };
    });
  },
};

function makeRoom(name, key) {
  const members = new Map();
  const peerHandlers = new Set();
  const messageHandlers = new Set();
  const outHandlers = new Set();
  let own = {};
  const byOf = (peer) => peer.split('.')[0];
  const describe = ([peer, presence]) => ({
    ...{ peer, presence },
    by: byOf(peer),
    sameTab: peer === line.me,
    isMe: byOf(peer) === line.account,
  });
  const peers = () => [describe([line.me, own]), ...[...members].map(describe)];
  const tell = (left = []) => peerHandlers.forEach((handler) => handler({ peers: peers(), left }));
  const drop = (gone) => {
    const left = gone.filter((peer) => members.has(peer)).map((peer) => describe([peer, members.get(peer)]));
    gone.forEach((peer) => members.delete(peer));
    if (left.length) {
      tell(left);
    }
  };
  const room = {
    ...{ name, key, entered: null, refuse: null, retry: 0 },
    /** Whether the server allows voice chat here. */
    talk: false,
    /** After a restart: messages kept until everybody who was here is back, and who is not back yet. */
    held: null,
    missing: new Set(),
    release() {
      const messages = room.held || [];
      room.held = null;
      messages.forEach((data) => act('say', name, data));
    },
    face: {
      peers,
      mayTalk: () => room.talk,
      onPeers(handler) {
        peerHandlers.add(handler);
        queueMicrotask(tell);
        return () => peerHandlers.delete(handler);
      },
      on(topic, handler) {
        messageHandlers.add(handler);
        return () => messageHandlers.delete(handler);
      },
      /** handler() runs when the owner of the world removed this player. */
      onOut(handler) {
        outHandlers.add(handler);
        return () => outHandlers.delete(handler);
      },
      async emit(topic, data) {
        if (room.held) {
          room.held.push(data);
        } else {
          act('say', name, data);
        }
      },
      async presence(fields) {
        const after = withoutNull({ ...own, ...fields });
        if (!same(after, own)) {
          own = after;
          actLatest('here', name, after);
        }
      },
      async leave() {
        rooms.delete(name);
        clearTimeout(room.retry);
        clearTimeout(room.wait);
        act('leave', name);
      },
    },
    /** rows are [peer id, presence]; isAll when these are all of them. */
    peersCame(rows, isAll) {
      for (const [peer, presence] of rows) {
        if (peer !== line.me) {
          members.set(peer, presence);
        }
      }
      rows.forEach(([peer]) => room.missing.delete(peer));
      if (!room.missing.size && (isAll || !room.again)) {
        room.release();
      }
      tell();
    },
    drop,
    sentOut: () => outHandlers.forEach((handler) => handler()),
    everybodyGone: () => drop([...members.keys()]),
    said: (peer, data) => messageHandlers.forEach((handler) => handler({ peer, sameTab: false, data })),
    /** The server started anew. missed are the messages that could not be sent. */
    startAnew(missed) {
      room.held = [...missed, ...(room.held || [])];
      room.missing = new Set(members.keys());
      clearTimeout(room.wait);
      room.wait = setTimeout(() => {
        room.drop([...room.missing]);
        room.missing.clear();
        room.release();
      }, REJOIN_MS);
      room.rejoin();
    },
    /** Go in again, and wait for whoever runs the world to be back first. */
    rejoin(until = performance.now() + REJOIN_MS) {
      act('join', name, key);
      actLatest('here', name, own);
      room.again = () => {
        if (performance.now() > until) {
          room.everybodyGone();
          return;
        }
        room.retry = setTimeout(() => room.rejoin(until), 700);
      };
    },
    again: null,
  };
  return room;
}

// ---- receiving ----

const RECEIVERS = {
  lobby(shown, gone) {
    shown.forEach(([peer, by, presence]) => seen.set(peer, { by, presence }));
    gone.forEach((peer) => seen.delete(peer));
    tellLobby();
  },
  peers(name, rows, isAll) {
    const room = rooms.get(name);
    if (room) {
      if (isAll) {
        room.again = null;
      }
      room.peersCame(rows, isAll);
      if (isAll) {
        room.entered?.();
      }
    }
  },
  voice(name, may) {
    const room = rooms.get(name);
    if (room) {
      room.talk = may === true;
    }
  },
  gone: (name, peer) => rooms.get(name)?.drop([peer]),
  say: (name, peer, data) => rooms.get(name)?.said(peer, data),
  out(name, why) {
    const room = rooms.get(name);
    if (!room) {
      return;
    }
    if (room.entered) {
      room.refuse();
    } else if (why === 'blocked') {
      room.sentOut();
    } else if (room.again) {
      room.again();
    } else {
      room.everybodyGone();
    }
  },
  guests: (key, guests) => guestHandlers.forEach((handler) => handler(key, guests)),
  answer(number, result) {
    settle(number, ({ resolve }) => resolve(result));
  },
  no(number, code) {
    settle(number, ({ reject }) => reject(fail(code)));
  },
};

function settle(number, how) {
  const question = line.asks.get(number);
  if (question) {
    line.asks.delete(number);
    clearTimeout(question.timer);
    how(question);
  }
}

function welcomed(me, account, isKnown, name) {
  const isBack = !!line.me;
  Object.assign(line, { me, account, name, open: true, tries: 0 });
  clearTimeout(line.lostTimer);
  line.lostTimer = 0;
  if (isBack && !isKnown) {
    const missed = line.waiting;
    line.waiting = [];
    [...line.asks.keys()].forEach((number) => settle(number, ({ reject }) => reject(fail('unavailable'))));
    seen.clear();
    act('lobby', lobbyPresence);
    rooms.forEach((room, name) =>
      room.startAnew(missed.filter(([kind, to]) => kind === 'say' && to === name).map(([, , data]) => data)),
    );
    anewHandlers.forEach((handler) => handler());
  }
  line.gotReady(true);
  flush();
}

function receive(text) {
  const [kind, ...rest] = JSON.parse(text);
  if (kind === 'welcome') {
    welcomed(...rest);
  } else if (Object.hasOwn(RECEIVERS, kind)) {
    RECEIVERS[kind](...rest);
  } else {
    newsHandlers.get(kind)?.(...rest);
  }
}

/** This key was replaced when somebody signed up, usually in another tab, which has kept the new one. */
function takeNewerKey() {
  if (line.me) {
    location.reload();
    return;
  }
  const kept = mySecret();
  if (kept === line.secret) {
    keepKey(null);
  }
  line.secret = mySecret();
}

function openSocket() {
  const socket = new WebSocket(new URL(address, location.href.replace(/^http/, 'ws')));
  line.socket = socket;
  socket.onopen = () => socket.send(JSON.stringify({ t: 'hi', secret: line.secret, tab: line.tab }));
  socket.onmessage = ({ data }) => receive(data);
  socket.onclose = ({ code }) => {
    if (line.socket !== socket) {
      return;
    }
    if (code === OLD_KEY) {
      takeNewerKey();
    }
    line.open = false;
    line.socket = null;
    if (!line.me && line.tries >= 3) {
      // Never got through. The next service that is asked for tries again.
      line.tries = 0;
      line.gotReady(false);
      line.ready = null;
      return;
    }
    if (!line.lostTimer) {
      line.lostTimer = setTimeout(() => {
        rooms.forEach((room) => room.everybodyGone());
        seen.clear();
        tellLobby();
      }, LOST_MS);
    }
    setTimeout(openSocket, Math.min(10000, 400 * 2 ** line.tries++) * (0.7 + Math.random() * 0.6));
  };
}

function connect() {
  if (!line.ready) {
    line.secret ||= mySecret();
    line.ready = new Promise((resolve) => {
      line.gotReady = resolve;
    });
    openSocket();
  }
  return line.ready;
}

if (isCloud) {
  addEventListener('pagehide', () => {
    if (line.open) {
      act('bye');
      flush();
    }
  });
}

// ---- the services ----

const docAt = (path) => ({
  async get() {
    const found = await ask('get', path);
    return { exists: !!found, data: () => found ?? undefined, metadata: { fromCache: false } };
  },
  set: (value) => ask('set', path, value),
  update: (value) => ask('update', path, value),
  delete: () => ask('delete', path),
  acquire: ({ ttlMs }) => ask('acquire', path, { ttlMs }),
  collection: (name) => ({ doc: (id) => docAt(`${path}/${name}/${id}`) }),
});

const SERVICES = {
  room: lobby,
  db: { doc: docAt },
  user: { id: async () => line.account },
  worlds: {
    ask,
    /** Who is logged in: { a account, n user name or null }. */
    who: () => ({ a: line.account, n: line.name }),
    /** handler(key, guests) runs when somebody came in or the owner changed who may do what. */
    onGuests: (handler) => guestHandlers.add(handler),
    /** handler(...) runs for every message of this kind that the server sends by itself (server/friends.js). */
    onNews: (kind, handler) => newsHandlers.set(kind, handler),
    /** handler() runs when the server no longer knew us and may have forgotten what we listen to. */
    onAnew: (handler) => anewHandlers.add(handler),
  },
};

export async function cloudService(name) {
  if (!Object.hasOwn(SERVICES, name) || !(await connect())) {
    return null;
  }
  return SERVICES[name];
}
