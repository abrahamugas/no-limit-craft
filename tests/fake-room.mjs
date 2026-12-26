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
 * Exports: createBus, installFakeRoom.
 * Careful: this copies only the behaviour the game depends on. `window.claude.use('sample')` (the AI
 *   fallback) resolves to null here, so commands never reach Claude in tests.
 */

/** A relay between pages: { attach(page), post(from, message) }. */
export function createBus() {
  const pages = [];
  return {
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
}

/** Runs in the page. */
function pageSide(myId) {
  const rooms = new Map();

  function getRoom(name) {
    if (rooms.has(name)) {
      return rooms.get(name);
    }
    const members = new Map([[myId, {}]]); // peer id -> presence
    const peerHandlers = new Set();
    const messageHandlers = new Set();
    const send = (kind, extra) => window.__fakeRoomPost({ room: name, kind, peer: myId, ...extra });
    const peers = () => [...members].map(([peer, presence]) => ({ peer, sameTab: peer === myId, presence }));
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

  window.__fakeRoomReceive = (message) => rooms.get(message.room)?.receive(message);
  window.claude = {
    async use(service) {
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

export async function installFakeRoom(page, peerId, bus) {
  bus.attach(page);
  await page.exposeFunction('__fakeRoomPost', (message) => bus.post(page, message));
  await page.addInitScript(pageSide, peerId);
}
