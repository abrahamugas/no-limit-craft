/*
 * Friends, group chats and mail at the game's own web address.
 *
 * What: who is friends with whom, who is online, chats of several friends, and a mailbox for everybody with an account.
 * How: a row in `friend` says that `account` wants `other` as a friend. Both rows together make them friends; one row
 *   alone is a request. Tables:
 *     friend (account, other, made)
 *     barred (account, other)               account blocked other
 *     chat   (id, name, owner)              owner picks who is in it
 *     member (chat, account, since, seen)   lines after `since` are theirs to read, those up to `seen` they have read
 *     line   (id, chat, account, text, made)
 *     mail   (id, account who it is for, sender, text, made, seen, world)   world is the key of the sender's world that
 *                                           the Join button goes to, or empty
 *   A page asks ['social', what, ...] (ASKS below). The hub sends changes by itself to every page that asked for 'load':
 *     ['social', { friends, asks, sent, barred, groups, mail }]   only the lists that changed, each of them whole
 *     ['online', account, true or false]                          a friend came or went
 *     ['line', chat, line]                                        somebody wrote in a group
 * Exports: Friends.
 * Careful: this is the lock. Only friends can send mail, be put in a group, or see who is online. A player who is
 *   blocked is not told: what they ask looks as if it was sent. Account ids come from the connection, never from a page.
 */
const MAX_FRIENDS = 100;
const MAX_ASKS_SHOWN = 50;
const MAX_GROUPS = 20;
const MAX_MEMBERS = 20;
const MAX_LINES = 100;
const MAX_MAIL = 100;
const MAX_TEXT = 200;
const MAX_MAIL_TEXT = 500;
const MAX_GROUP_NAME = 24;
/** In ten minutes, for each account (Accounts.count). */
const MOST = { ask: 40, group: 60, line: 300, mail: 40 };

/** One line without control characters or marks that turn the writing direction around. */
const clean = (text, length) =>
  [
    ...String(text ?? '')
      .slice(0, 4 * length)
      .replace(/[\p{Cc}\s]+/gu, ' ')
      .replace(/[\u202a-\u202e\u2066-\u2069]/g, ''),
  ]
    .slice(0, length)
    .join('')
    .trim();

function fail(code) {
  throw new Error(code);
}

export class Friends {
  /**
   * invite(owner, world id, account, name) lets somebody into a world of the owner and answers with its key.
   * tell(account, message) sends to every open page of an account, isOnline(account) says whether there is one.
   */
  constructor(sql, accounts, { tell, isOnline, invite }) {
    Object.assign(this, { sql, accounts, tell, isOnline, invite });
    for (const table of [
      'friend (account TEXT, other TEXT, made INT, PRIMARY KEY (account, other))',
      'barred (account TEXT, other TEXT, PRIMARY KEY (account, other))',
      'chat (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, owner TEXT)',
      'member (chat INT, account TEXT, since INT, seen INT, PRIMARY KEY (chat, account))',
      'line (id INTEGER PRIMARY KEY AUTOINCREMENT, chat INT, account TEXT, text TEXT, made INT)',
      'mail (id INTEGER PRIMARY KEY AUTOINCREMENT, account TEXT, sender TEXT, text TEXT, made INT, seen INT, world TEXT)',
    ]) {
      sql.exec(`CREATE TABLE IF NOT EXISTS ${table}`);
    }
    sql.exec('CREATE INDEX IF NOT EXISTS friend_other ON friend (other)');
    sql.exec('CREATE INDEX IF NOT EXISTS member_account ON member (account)');
    sql.exec('CREATE INDEX IF NOT EXISTS line_chat ON line (chat, id)');
    sql.exec('CREATE INDEX IF NOT EXISTS mail_account ON mail (account, id)');
  }

  rows(query, ...values) {
    return this.sql.exec(query, ...values).toArray();
  }

  /** One of ASKS, for somebody with an account. */
  ask(account, what, ...rest) {
    if (!Object.hasOwn(ASKS, what)) {
      fail('invalid_argument');
    }
    return ASKS[what].call(this, account, ...rest);
  }

  limit(what, account) {
    this.accounts.count(`${what} ${account}`, MOST[what]);
  }

  // ---- friends ----

  wants(account, other) {
    return this.rows('SELECT 1 FROM friend WHERE account = ? AND other = ?', account, other).length > 0;
  }

  areFriends(account, other) {
    return this.wants(account, other) && this.wants(other, account);
  }

  hasBarred(account, other) {
    return this.rows('SELECT 1 FROM barred WHERE account = ? AND other = ?', account, other).length > 0;
  }

  /** [{ a account, n name }] of everybody who is friends with this account. */
  friendsOf(account) {
    return this.rows(
      `SELECT p.account AS a, p.name AS n FROM friend f
         JOIN friend g ON g.account = f.other AND g.other = f.account
         JOIN person p ON p.account = f.other
         WHERE f.account = ?`,
      account,
    );
  }

  people(account) {
    return {
      friends: this.friendsOf(account).map((friend) => ({ ...friend, on: this.isOnline(friend.a) })),
      asks: this.rows(
        `SELECT p.account AS a, p.name AS n FROM friend f JOIN person p ON p.account = f.account
           WHERE f.other = ?1
             AND NOT EXISTS (SELECT 1 FROM friend WHERE account = ?1 AND other = f.account)
             AND NOT EXISTS (SELECT 1 FROM barred WHERE account = ?1 AND other = f.account)
           ORDER BY f.made DESC LIMIT ${MAX_ASKS_SHOWN}`,
        account,
      ),
      sent: this.rows(
        `SELECT p.account AS a, p.name AS n FROM friend f JOIN person p ON p.account = f.other
           WHERE f.account = ?1 AND NOT EXISTS (SELECT 1 FROM friend WHERE account = f.other AND other = ?1)
           ORDER BY f.made DESC`,
        account,
      ),
      barred: this.rows(
        'SELECT p.account AS a, p.name AS n FROM barred b JOIN person p ON p.account = b.other WHERE b.account = ?',
        account,
      ),
    };
  }

  tellPeople(...accounts) {
    accounts.forEach((account) => this.tell(account, ['social', this.people(account)]));
  }

  /** The first page of somebody opened, or the last one closed. */
  cameOrWent(account, isOn) {
    this.friendsOf(account).forEach(({ a }) => this.tell(a, ['online', account, isOn]));
  }

  want(account, other) {
    const { n } = this.rows('SELECT COUNT(*) AS n FROM friend WHERE account = ?', account)[0];
    if (n >= MAX_FRIENDS) {
      fail('full');
    }
    this.sql.exec('INSERT OR IGNORE INTO friend VALUES (?, ?, ?)', account, other, Date.now());
    this.tellPeople(account);
    if (!this.hasBarred(other, account)) {
      this.tellPeople(other);
    }
    return { isFriend: this.wants(other, account) };
  }

  /** Not friends any more, and no request either way. Neither stays in a group that the other one made. */
  part(account, other) {
    this.sql.exec(
      'DELETE FROM friend WHERE (account = ?1 AND other = ?2) OR (account = ?2 AND other = ?1)',
      ...[account, other],
    );
    for (const [owner, member] of [
      [account, other],
      [other, account],
    ]) {
      this.rows(
        'SELECT c.id FROM chat c JOIN member m ON m.chat = c.id WHERE c.owner = ? AND m.account = ?',
        ...[owner, member],
      ).forEach(({ id }) => this.takeOut(id, member));
    }
  }

  // ---- group chats ----

  /** The chat, if this account is in it. */
  chat(account, id) {
    const [found] = this.rows(
      `SELECT c.id, c.name, c.owner, m.since, m.seen FROM chat c JOIN member m ON m.chat = c.id
         WHERE c.id = ? AND m.account = ?`,
      ...[Number(id) || 0, account],
    );
    return found || fail('no_group');
  }

  members(id) {
    return this.rows(
      `SELECT p.account AS a, p.name AS n FROM member m JOIN person p ON p.account = m.account
         WHERE m.chat = ? ORDER BY m.rowid`,
      id,
    );
  }

  /** What this account may read in a group: nothing between two players of whom one blocked the other. */
  lines(account, { id, since }, after = 0) {
    return this.rows(
      `SELECT l.id, l.account AS a, p.name AS n, l.text AS t, l.made AS at
         FROM line l JOIN person p ON p.account = l.account
         WHERE l.chat = ?1 AND l.id > ?2 AND NOT EXISTS (SELECT 1 FROM barred
           WHERE (account = ?3 AND other = l.account) OR (account = l.account AND other = ?3))
         ORDER BY l.id`,
      ...[id, Math.max(since, after), account],
    );
  }

  /** [{ id, n name, o owner, m members, new how many lines they have not read }] */
  groups(account) {
    return this.rows(
      `SELECT c.id, c.name, c.owner, m.since, m.seen FROM chat c JOIN member m ON m.chat = c.id
         WHERE m.account = ? ORDER BY c.id`,
      account,
    ).map((chat) => ({
      ...{ id: chat.id, n: chat.name, o: chat.owner, m: this.members(chat.id) },
      new: this.lines(account, chat, chat.seen).filter(({ a }) => a !== account).length,
    }));
  }

  tellGroups(accounts) {
    accounts.forEach((account) => this.tell(account, ['social', { groups: this.groups(account) }]));
  }

  putIn(chat, accounts) {
    const last = this.rows('SELECT MAX(id) AS id FROM line WHERE chat = ?', chat)[0].id || 0;
    for (const account of accounts) {
      const { n } = this.rows('SELECT COUNT(*) AS n FROM member WHERE account = ?', account)[0];
      if (n >= MAX_GROUPS) {
        fail('too_many_groups');
      }
      this.sql.exec('INSERT OR IGNORE INTO member VALUES (?, ?, ?, ?)', chat, account, last, last);
    }
    if (this.members(chat).length > MAX_MEMBERS) {
      fail('group_full');
    }
  }

  /** When the owner goes, the group belongs to whoever is in it longest. An empty one is deleted. */
  takeOut(id, account) {
    this.sql.exec('DELETE FROM member WHERE chat = ? AND account = ?', id, account);
    const left = this.members(id).map(({ a }) => a);
    if (left.length) {
      this.sql.exec('UPDATE chat SET owner = ? WHERE id = ? AND owner = ?', left[0], id, account);
    } else {
      this.sql.exec('DELETE FROM chat WHERE id = ?', id);
      this.sql.exec('DELETE FROM line WHERE chat = ?', id);
    }
    this.tellGroups([account, ...left]);
  }

  /** The accounts in a list from a page, which all have to be friends. */
  onlyFriends(account, list) {
    const accounts = [...new Set(Array.isArray(list) ? list.slice(0, MAX_MEMBERS).map(String) : [])];
    if (!accounts.length || !accounts.every((other) => this.areFriends(account, other))) {
      fail('not_friends');
    }
    return accounts;
  }

  // ---- mail ----

  mail(account) {
    return this.rows(
      `SELECT m.id, m.sender AS a, p.name AS n, m.text AS t, m.made AS at, m.seen,
           m.world AS w, (SELECT name FROM world WHERE key = m.world) AS wn
         FROM mail m JOIN person p ON p.account = m.sender WHERE m.account = ? ORDER BY m.id DESC`,
      account,
    );
  }

  tellMail(account) {
    this.tell(account, ['social', { mail: this.mail(account) }]);
  }
}

/** What a page may ask. `this` is Friends, `account` who asks. */
const ASKS = {
  load(account) {
    return { ...this.people(account), groups: this.groups(account), mail: this.mail(account) };
  },

  /** By user name. Asking somebody who asked you first makes you friends. */
  add(account, name) {
    this.limit('ask', account);
    const person = this.accounts.named(name);
    if (!person) {
      fail('no_player');
    }
    const other = person.account;
    if (other === account) {
      fail('yourself');
    }
    if (this.hasBarred(account, other)) {
      fail('you_blocked');
    }
    if (this.areFriends(account, other)) {
      fail('friends_already');
    }
    return { ...this.want(account, other), name: person.name };
  },
  accept(account, other) {
    if (!this.wants(String(other), account) || this.hasBarred(account, String(other))) {
      fail('no_player');
    }
    return this.want(account, String(other));
  },
  /** Say no to a request, take one back, or stop being friends. */
  remove(account, other) {
    const isBarred = this.hasBarred(String(other), account);
    this.part(account, String(other));
    this.tellPeople(account, ...(isBarred ? [] : [String(other)]));
  },
  block(account, other) {
    if (String(other) === account || !this.accounts.person(String(other))) {
      fail('no_player');
    }
    this.limit('ask', account);
    this.part(account, String(other));
    this.sql.exec('INSERT OR IGNORE INTO barred VALUES (?, ?)', account, String(other));
    this.tellPeople(account, String(other));
  },
  unblock(account, other) {
    this.sql.exec('DELETE FROM barred WHERE account = ? AND other = ?', account, String(other));
    this.tellPeople(account);
  },

  makeGroup(account, name, list) {
    this.limit('group', account);
    const others = this.onlyFriends(account, list);
    const { id } = this.rows(
      'INSERT INTO chat (name, owner) VALUES (?, ?) RETURNING id',
      ...[clean(name, MAX_GROUP_NAME) || 'Group chat', account],
    )[0];
    this.putIn(id, [account, ...others]);
    this.tellGroups([account, ...others]);
    return id;
  },
  addToGroup(account, id, list) {
    this.limit('group', account);
    const chat = this.chat(account, id);
    if (chat.owner !== account) {
      fail('permission_denied');
    }
    this.putIn(chat.id, this.onlyFriends(account, list));
    this.tellGroups(this.members(chat.id).map(({ a }) => a));
  },
  /** The owner takes somebody out, or anybody leaves by themselves. */
  leaveGroup(account, id, who = account) {
    const chat = this.chat(account, id);
    if (who !== account && chat.owner !== account) {
      fail('permission_denied');
    }
    this.takeOut(chat.id, String(who));
  },
  lines(account, id) {
    return this.lines(account, this.chat(account, id));
  },
  write(account, id, words) {
    const chat = this.chat(account, id);
    const text = clean(words, MAX_TEXT) || fail('invalid_argument');
    this.limit('line', account);
    const made = Date.now();
    const line = this.rows(
      'INSERT INTO line (chat, account, text, made) VALUES (?, ?, ?, ?) RETURNING id',
      ...[chat.id, account, text, made],
    )[0].id;
    this.sql.exec(
      `DELETE FROM line WHERE chat = ?1 AND id <= (SELECT id FROM line WHERE chat = ?1
         ORDER BY id DESC LIMIT 1 OFFSET ${MAX_LINES})`,
      chat.id,
    );
    const message = [
      'line',
      chat.id,
      { id: line, a: account, n: this.accounts.person(account).name, t: text, at: made },
    ];
    for (const { a } of this.members(chat.id)) {
      if (a === account || !(this.hasBarred(a, account) || this.hasBarred(account, a))) {
        this.tell(a, message);
      }
    }
  },
  /** Everything in this group up to this line has been read. */
  readGroup(account, id, line) {
    const chat = this.chat(account, id);
    this.sql.exec(
      'UPDATE member SET seen = MAX(seen, ?) WHERE chat = ? AND account = ?',
      ...[Number.isSafeInteger(line) ? line : 0, chat.id, account],
    );
  },

  /** With `world`, the id of a world of the sender, the mail has a Join button and the friend may come in there. */
  sendMail(account, to, words, world = '') {
    const other = String(to);
    const text = clean(words, MAX_MAIL_TEXT) || fail('invalid_argument');
    if (!this.areFriends(account, other)) {
      fail('not_friends');
    }
    this.limit('mail', account);
    const { n } = this.rows('SELECT COUNT(*) AS n FROM mail WHERE account = ?', other)[0];
    if (n >= MAX_MAIL) {
      const [old] = this.rows(
        'SELECT id FROM mail WHERE account = ? AND seen = 1 ORDER BY id LIMIT 1',
        other,
      );
      // Mail that nobody has read yet is never thrown away.
      this.sql.exec('DELETE FROM mail WHERE id = ?', old?.id ?? fail('mailbox_full'));
    }
    const key = world ? this.invite(account, String(world), other, this.accounts.person(other).name) : '';
    this.sql.exec(
      'INSERT INTO mail (account, sender, text, made, seen, world) VALUES (?, ?, ?, ?, 0, ?)',
      ...[other, account, text, Date.now(), key],
    );
    this.tellMail(other);
  },
  readMail(account, upTo) {
    this.sql.exec(
      'UPDATE mail SET seen = 1 WHERE account = ? AND id <= ? AND seen = 0',
      ...[account, Number.isSafeInteger(upTo) ? upTo : 0],
    );
    this.tellMail(account);
  },
  deleteMail(account, id) {
    this.sql.exec('DELETE FROM mail WHERE id = ? AND account = ?', Number(id) || 0, account);
    this.tellMail(account);
  },
};
