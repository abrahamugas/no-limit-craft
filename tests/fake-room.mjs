/*
 * A stand-in for the hosted page's "room" service, for testing multiplayer offline.
 *
 * What: gives each test page a `window.claude.use('room')` that behaves like the real one closely
 *   enough for the game: a lobby everyone is in, named rooms, presence, and broadcast messages.
 * How: installFakeRoom(page, peerId, bus) adds a script to the page before the game loads. Pages talk
 *   through `bus`, a plain relay living in the test process: whatever one page posts is delivered to
 *   every other page. The page-side object offers exactly the calls the game uses:
 *     lobby.peers(), lobby.onPeers(onChange, onClose), lobby.presence(data), lobby.join(name)
 *     room.on('g', handler), room.onPeers(handler), room.emit('g', data), room.presence(data),
 *     room.leave()
 *   A peer is { peer, sameTab, presence }; a peers change is { peers: [...], left: [...] }.
 *   With an account, installFakeRoom(page, peerId, bus, account) also gives the page `use('user')` and `use('db')`:
 *   a store in the test process with the same access rules as the page declares, shared by every page of the bus.
 *   bus.data is that store (path -> document) and bus.broken a set of accounts that can't reach it.
 * Exports: createBus, installFakeRoom.
 * Careful: this copies only the behaviour the game depends on. `window.claude.use('sample')` (the AI
 *   fallback) resolves to null here, so commands never reach Claude in tests.
 */

/** A relay between pages: { attach(page), post(from, message) }. */
export function createBus() {
  const pages = [];
  const leases = new Map();
  const bus = {
    data: new Map(),
    broken: new Set(),
    refused: [],
    /** One call to the store: get, set, update, delete or acquire. */
    store(account, action, path, value) {
      if (bus.broken.has(account)) {
        return { error: 'unavailable' };
      }
      const [root, owner] = path.split('/');
      if (action !== 'get' && root !== 'runs' && owner !== account) {
        bus.refused.push([account, action, path]);
        return { error: 'invalid_argument' };
      }
      if (value && JSON.stringify(value).length > 256 * 1024) {
        return { error: 'invalid_argument' };
      }
      const now = performance.now();
      if (action === 'acquire') {
        const lease = leases.get(path);
        const acquired = !lease || lease.until < now || lease.holder === value.holder;
        if (acquired) {
          leases.set(path, { holder: value.holder, until: now + value.ttlMs });
        }
        return { result: { acquired } };
      }
      if (action === 'set') {
        bus.data.set(path, value);
      }
      if (action === 'update') {
        if (!bus.data.has(path)) {
          return { error: 'invalid_argument' };
        }
        bus.data.set(path, { ...bus.data.get(path), ...value });
      }
      if (action === 'delete') {
        bus.data.delete(path);
      }
      return { result: action === 'get' ? bus.data.get(path) : null };
    },
    attach(page) {
      pages.push(page);
    },
    post(from, message) {
      for (const page of pages) {
        if (page !== from && !page.isClosed()) {
          page.evaluate((m) => window.__fakeRoomReceive(m), message).catch(() => {});
        }
      }
    },
  };
  return bus;
}

/** Runs in the page. */
function pageSide([firstId, account]) {
  // Like the real service: a page that is loaded again is somebody new, and the one before it is gone.
  const loads = Number(sessionStorage.getItem('fakeRoomLoads')) || 0;
  sessionStorage.setItem('fakeRoomLoads', loads + 1);
  const idOf = (load) => (load ? `${firstId}~${load}` : firstId);
  const myId = idOf(loads);
  const rooms = new Map();
  const accounts = new Map([[myId, account]]);

  function getRoom(name) {
    if (rooms.has(name)) {
      return rooms.get(name);
    }
    const members = new Map([[myId, {}]]); // peer id -> presence
    const peerHandlers = new Set();
    const messageHandlers = new Set();
    const send = (kind, extra) =>
      window.__fakeRoomPost({ room: name, kind, peer: myId, by: account, ...extra });
    const peers = () =>
      [...members].map(([peer, presence]) => ({
        peer,
        sameTab: peer === myId,
        presence,
        by: accounts.get(peer) || null,
        isMe: peer === myId || (!!account && accounts.get(peer) === account),
      }));
    const changed = (left = []) => peerHandlers.forEach((handler) => handler({ peers: peers(), left }));
    const room = {
      joined: false,
      peers,
      onPeers(handler) {
        peerHandlers.add(handler);
        return () => peerHandlers.delete(handler);
      },
      on(type, handler) {
        messageHandlers.add(handler);
        return () => messageHandlers.delete(handler);
      },
      async presence(data) {
        // Like the real service: fields are merged, and null removes one.
        const merged = Object.fromEntries(
          Object.entries({ ...members.get(myId), ...data }).filter(([, value]) => value !== null),
        );
        members.set(myId, merged);
        send('presence', { presence: merged });
        queueMicrotask(() => changed());
      },
      async emit(type, data) {
        send('emit', { data: JSON.parse(JSON.stringify(data)) });
      },
      async join(other) {
        const joined = getRoom(other);
        joined.enter();
        return joined;
      },
      async leave() {
        room.joined = false;
        send('leave');
        rooms.delete(name);
      },
      enter() {
        room.joined = true;
        send('join', { presence: members.get(myId) });
      },
      receive(message) {
        accounts.set(message.peer, message.by);
        if (!room.joined) {
          return;
        }
        if (message.kind === 'join' || message.kind === 'here' || message.kind === 'presence') {
          members.set(message.peer, message.presence || {});
          if (message.kind === 'join') {
            send('here', { presence: members.get(myId) });
          }
          changed();
        }
        if (message.kind === 'leave' && members.has(message.peer)) {
          const gone = { peer: message.peer, sameTab: false, presence: members.get(message.peer) };
          members.delete(message.peer);
          changed([gone]);
        }
        if (message.kind === 'emit') {
          messageHandlers.forEach((handler) =>
            handler({ peer: message.peer, sameTab: false, data: message.data }),
          );
        }
      },
    };
    rooms.set(name, room);
    return room;
  }

  window.__fakeRoomReceive = (message) =>
    (message.room ? [rooms.get(message.room)] : [...rooms.values()]).forEach((room) =>
      room?.receive(message),
    );
  if (loads) {
    window.__fakeRoomPost({ room: null, kind: 'leave', peer: idOf(loads - 1), by: account });
  }
  const call = async (...args) => {
    const { result, error } = await window.__fakeStore(...args);
    if (error) {
      throw Object.assign(new Error(error), { code: error });
    }
    return result;
  };
  const kept = new Map(); // path -> what this page read there before
  const doc = (path) => {
    if (path.split('/').length % 2) {
      throw new TypeError('not a document: ' + path);
    }
    return {
      async get() {
        const data = await call('get', path);
        const answer = (fields, fromCache) => ({
          exists: !!fields,
          data: () => fields ?? undefined,
          metadata: { fromCache, hasPendingWrites: false },
        });
        // Like the real service may: when something is new, what this page knew before comes first, marked as such.
        const old = kept.get(path);
        kept.set(path, data);
        const changed = JSON.stringify(old) !== JSON.stringify(data);
        return changed ? answer(old, true) : answer(data, false);
      },
      set: (value) => call('set', path, value),
      update: (value) => call('update', path, value),
      delete: () => call('delete', path),
      acquire: (options) => call('acquire', path, options),
      collection: (name) => ({ doc: (id) => doc(`${path}/${name}/${id}`) }),
    };
  };

  window.claude = {
    async use(service) {
      if (account && service === 'user') {
        return { id: async () => account };
      }
      if (account && service === 'db') {
        return { doc };
      }
      if (service !== 'room') {
        return null;
      }
      const lobby = getRoom('lobby');
      if (!lobby.joined) {
        lobby.enter();
      }
      return lobby;
    },
  };
}

export async function installFakeRoom(page, peerId, bus, account = null) {
  bus.attach(page);
  await page.exposeFunction('__fakeRoomPost', (message) => bus.post(page, message));
  if (account) {
    await page.exposeFunction('__fakeStore', (...args) => bus.store(account, ...args));
  }
  await page.addInitScript(pageSide, [peerId, account]);
}
