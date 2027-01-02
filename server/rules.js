/*
 * Who may do what at the game's own web address.
 *
 * What: worlds, their access setting, invite links, guests and blocked players, kept in the hub's database.
 * How: a world key is "<owner account>~<world id>". Tables:
 *     world  (key, owner, id, name, w owner's nickname, pub 1 when public, rank and away for people from the
 *             public list, seen)   rank: 0 visitor, 1 member. away: 0 look around, 1 closed, 2 their usual rank.
 *     link   (code, key, r, b)          r 0 visitor or 1 member, b 1 when members may build without the owner
 *     guest  (key, account, n, r, b, p, fixed) everybody who ever came in; p 1 when they came from the
 *             public list, fixed 1 when the owner chose what they may do, which no link changes again
 *     block  (key, account, n)          removed by the owner
 *   A guest from the public list has what the setting says now, not what it said when they came.
 * Exports: CODE, Rules.
 * Careful: this is the lock. The browser checks the same things (src/js/net/away.js), but only to show the
 *   right thing on the screen. Accounts are vouched for by server/hub.js.
 */
export const CODE = /^[a-hjkmnp-z2-9]{8}$/;
const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789';

export const PUBLIC_AWAY = { look: 0, closed: 1, usual: 2 };
const MAX_LINKS = 12;
const MAX_GUESTS = 300;
const MAX_LISTED = 60;
const MAX_WORLDS = 60;

const flag = (value) => (value ? 1 : 0);
const shortText = (value, length) =>
  String(value ?? '')
    .replace(/[\p{C}]/gu, '')
    .trim()
    .slice(0, length);

function newCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  // Numbers past the last full round would make some letters more likely.
  const fair = [...bytes].filter((byte) => byte < 256 - (256 % LETTERS.length));
  return fair.length < 8
    ? newCode()
    : fair
        .slice(0, 8)
        .map((byte) => LETTERS[byte % LETTERS.length])
        .join('');
}

export class Rules {
  constructor(sql) {
    this.sql = sql;
    for (const table of [
      'world (key TEXT PRIMARY KEY, owner TEXT, id TEXT, name TEXT, w TEXT, pub INT, rank INT, away INT, seen INT)',
      'link (code TEXT PRIMARY KEY, key TEXT, r INT, b INT)',
      'guest (key TEXT, account TEXT, n TEXT, r INT, b INT, p INT, seen INT, fixed INT, PRIMARY KEY (key, account))',
      'block (key TEXT, account TEXT, n TEXT, PRIMARY KEY (key, account))',
    ]) {
      sql.exec(`CREATE TABLE IF NOT EXISTS ${table}`);
    }
    sql.exec('CREATE INDEX IF NOT EXISTS link_key ON link (key)');
    sql.exec('CREATE INDEX IF NOT EXISTS world_pub ON world (pub, seen)');
    sql.exec('CREATE INDEX IF NOT EXISTS world_owner ON world (owner)');
  }

  rows(query, ...values) {
    return this.sql.exec(query, ...values).toArray();
  }

  world(key) {
    return this.rows('SELECT * FROM world WHERE key = ?', key)[0] || null;
  }

  /** The owner's world, written down the first time it is used. */
  ownWorld(owner, id, name, nickname) {
    const key = `${owner}~${id}`;
    const known = this.world(key);
    if (!known) {
      if (this.rows('SELECT COUNT(*) AS n FROM world WHERE owner = ?', owner)[0].n >= MAX_WORLDS) {
        throw new Error('quota_exceeded');
      }
      this.sql.exec(
        'INSERT INTO world VALUES (?, ?, ?, ?, ?, 0, 0, 0, ?)',
        ...[
          key,
          owner,
          id,
          shortText(name, 24) || 'A world',
          shortText(nickname, 16) || 'Player',
          Date.now(),
        ],
      );
    } else if (name) {
      this.sql.exec(
        'UPDATE world SET name = ?, w = ?, seen = ? WHERE key = ?',
        ...[shortText(name, 24) || known.name, shortText(nickname, 16) || known.w, Date.now(), key],
      );
    }
    return key;
  }

  guestRow(key, account) {
    return this.rows('SELECT * FROM guest WHERE key = ? AND account = ?', key, account)[0] || null;
  }

  isBlocked(key, account) {
    return this.rows('SELECT 1 FROM block WHERE key = ? AND account = ?', key, account).length > 0;
  }

  /** May this account come into this world at all, at least while its owner is there? */
  mayEnter(account, key) {
    const world = this.world(key);
    if (!world) {
      return false;
    }
    if (world.owner === account) {
      return true;
    }
    const guest = this.guestRow(key, account);
    return !!guest && (!guest.p || !!world.pub);
  }

  /** Without the owner: 2 the owner, 1 may build, 0 may look around, -1 may not come in. */
  standing(account, key) {
    if (!this.mayEnter(account, key)) {
      return -1;
    }
    const world = this.world(key);
    if (world.owner === account) {
      return 2;
    }
    const { r, b, c } = this.seenAs(world, this.guestRow(key, account));
    return c ? -1 : flag(r && b);
  }

  /** A guest as the game knows them: { a account, n, r, b, p, c 1 when closed to them without the owner }. */
  seenAs(world, { account, n, r, b, p }) {
    if (!p) {
      return { a: account, n, r, b };
    }
    const builds = world.rank && world.away === PUBLIC_AWAY.usual;
    return {
      ...{ a: account, n, r: world.rank, b: flag(builds), p: 1 },
      ...(world.away === PUBLIC_AWAY.closed ? { c: 1 } : {}),
    };
  }

  guests(key) {
    const world = this.world(key);
    if (!world) {
      return [];
    }
    return this.rows('SELECT * FROM guest WHERE key = ? ORDER BY p, seen DESC', key)
      .filter((guest) => !guest.p || world.pub)
      .map((guest) => this.seenAs(world, guest));
  }

  /** Everything the owner's screen shows. */
  settings(key) {
    const { pub, rank, away } = this.world(key);
    return {
      pub,
      rank,
      away,
      links: this.rows('SELECT code, r, b FROM link WHERE key = ? ORDER BY rowid', key),
      guests: this.guests(key),
      blocked: this.rows('SELECT account AS a, n FROM block WHERE key = ?', key),
    };
  }

  setAccess(key, { pub, rank, away }) {
    this.sql.exec(
      'UPDATE world SET pub = ?, rank = ?, away = ? WHERE key = ?',
      ...[flag(pub), flag(rank), [0, 1, 2].includes(away) ? away : 0, key],
    );
  }

  makeLink(key, { r, b }) {
    if (this.rows('SELECT code FROM link WHERE key = ?', key).length >= MAX_LINKS) {
      throw new Error('too_many');
    }
    const code = newCode();
    this.sql.exec('INSERT INTO link VALUES (?, ?, ?, ?)', code, key, flag(r), flag(r && b));
    return code;
  }

  dropLink(key, code) {
    this.sql.exec('DELETE FROM link WHERE code = ? AND key = ?', String(code), key);
  }

  putGuest(key, account, n, { r, b, p, fixed }) {
    this.sql.exec(
      'INSERT OR REPLACE INTO guest VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      ...[
        key,
        account,
        shortText(n, 16) || 'Player',
        flag(r),
        flag(r && b),
        flag(p),
        Date.now(),
        flag(fixed),
      ],
    );
    // People from the public list who have not been here for longest are forgotten first.
    this.sql.exec(
      `DELETE FROM guest WHERE key = ?1 AND p = 1 AND account NOT IN
         (SELECT account FROM guest WHERE key = ?1 AND p = 1 ORDER BY seen DESC LIMIT ${MAX_GUESTS})`,
      key,
    );
  }

  /** Somebody logs in: what they may do as `from` goes to their account `to`, unless it has its own standing. */
  passOnGuests(from, to) {
    this.sql.exec(
      `INSERT OR IGNORE INTO guest (key, account, n, r, b, p, seen, fixed)
         SELECT key, ?2, n, r, b, p, seen, fixed FROM guest WHERE account = ?1
           AND key NOT IN (SELECT key FROM block WHERE account = ?2)
           AND key NOT IN (SELECT key FROM world WHERE owner = ?2)`,
      ...[from, to],
    );
  }

  /** The owner asks somebody in by mail: they may build while the owner plays, unless more was allowed before. */
  invite(owner, id, account, nickname) {
    const key = `${owner}~${id}`;
    if (this.world(key)?.owner !== owner) {
      throw new Error('no_world');
    }
    if (this.isBlocked(key, account)) {
      throw new Error('removed');
    }
    const before = this.guestRow(key, account);
    if (!before || before.p) {
      const { n } = this.rows('SELECT COUNT(*) AS n FROM guest WHERE key = ? AND p = 0', key)[0];
      if (n >= MAX_GUESTS) {
        throw new Error('world_full');
      }
      this.putGuest(key, account, nickname, { r: 1, b: 0, p: 0 });
    }
    return key;
  }

  changeGuest(key, account, { r, b }) {
    const guest = this.guestRow(key, account);
    if (guest) {
      this.putGuest(key, account, guest.n, { r, b, p: 0, fixed: 1 });
    }
  }

  block(key, account) {
    const n = this.guestRow(key, account)?.n || 'Player';
    this.sql.exec('INSERT OR REPLACE INTO block VALUES (?, ?, ?)', key, account, n);
    this.sql.exec('DELETE FROM guest WHERE key = ? AND account = ?', key, account);
  }

  unblock(key, account) {
    this.sql.exec('DELETE FROM block WHERE key = ? AND account = ?', key, account);
  }

  /**
   * Somebody follows a link ({ code }) or picks a world from the list or their own invitations ({ key }).
   * Returns { invite, key } or { error }.
   */
  enter(account, { code, key: wanted }, nickname) {
    const link = CODE.test(code) ? this.rows('SELECT * FROM link WHERE code = ?', code)[0] : null;
    const key = link ? link.key : String(wanted ?? '');
    const world = this.world(key);
    if (!world || (code && !link)) {
      return { error: code ? 'no_link' : 'no_world' };
    }
    if (world.owner !== account) {
      if (this.isBlocked(key, account)) {
        return { error: 'blocked' };
      }
      const before = this.guestRow(key, account);
      if (link) {
        const n = this.rows('SELECT COUNT(*) AS n FROM guest WHERE key = ? AND p = 0', key)[0].n;
        if (!before && n >= MAX_GUESTS) {
          return { error: 'full' };
        }
        // A second link never takes away what the first one gave.
        const old = before && !before.p ? before : { r: 0, b: 0 };
        const both = { r: old.r || link.r, b: old.b || link.b };
        this.putGuest(key, account, nickname, before?.fixed ? before : both);
      } else if (before && !before.p) {
        this.putGuest(key, account, nickname, before);
      } else if (world.pub) {
        this.putGuest(key, account, nickname, { r: 0, b: 0, p: 1 });
      } else {
        return { error: 'no_world' };
      }
    }
    return { key, invite: { id: world.id, o: world.owner, n: world.name, w: world.w } };
  }

  /** Public worlds, newest first. ownerIsIn(key) says whether the owner is playing it, count(key) how many are. */
  listed(ownerIsIn, count) {
    return this.rows('SELECT * FROM world WHERE pub = 1 ORDER BY seen DESC LIMIT 300')
      .filter(({ key, away }) => away !== PUBLIC_AWAY.closed || ownerIsIn(key))
      .map(({ key, id, owner, name, w, rank }) => ({ key, id, o: owner, n: name, w, rank, on: count(key) }))
      .sort((a, b) => b.on - a.on)
      .slice(0, MAX_LISTED);
  }

  forget(key) {
    for (const table of ['world', 'link', 'guest', 'block']) {
      this.sql.exec(`DELETE FROM ${table} WHERE key = ?`, key);
    }
  }
}
