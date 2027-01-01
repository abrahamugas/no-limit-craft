/*
 * Accounts at the game's own web address: a user name and a password.
 *
 * What: signing up, logging in and logging out, and whose key belongs to which account.
 * How: every browser has a key. Without an account the hub makes the account id from the key itself (accountFor()
 *   in server/hub.js). Signing up puts a name and password on that id, so worlds, links and guests keep working,
 *   and logging in elsewhere gives that browser a new key for the same id. Tables:
 *     person  (account, name, low the name to compare with, salt, hash, player the player number, made)
 *     session (key a hash of the browser's key, account, made)
 *   Passwords are kept as scrypt hashes, each with its own salt. The key that an account was made with stops
 *   working on its own: from then on only keys in `session` count.
 * Exports: Accounts, hashKey.
 * Careful: a wrong name and a wrong password get the same answer and take the same time. Every try is counted by
 *   internet address, because hashing takes time that everybody's game shares. Addresses are only in memory.
 *   Errors are codes that src/js/net/account.js turns into sentences.
 */
import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';

const NAME = /^[\p{L}\p{N}_-]{3,16}$/u;
const MIN_PASSWORD = 8;
const MAX_PASSWORD = 100;
const MAX_SESSIONS = 20;
/** 16 MB and a few hundredths of a second for each password. The hub has 128 MB in all. */
const SCRYPT = { N: 16384, r: 8, p: 1 };
const HASH_BYTES = 32;

const WINDOW_MS = 600000;
/** Tries within WINDOW_MS: from one internet address, wrong ones for one name, new accounts from one address. */
const MAX_TRIES = 40;
const MAX_WRONG = 50;
const MAX_NEW = 10;

const cleanName = (name) => (typeof name === 'string' ? name.normalize('NFKC').trim() : '');
const lowName = (name) => name.toLowerCase();
const isPassword = (text) => typeof text === 'string' && text.length <= MAX_PASSWORD;
const hashPassword = (password, salt) =>
  scryptSync(password.normalize('NFKC'), salt, HASH_BYTES, SCRYPT).toString('hex');
const NOBODY = { salt: '00'.repeat(16), hash: '00'.repeat(HASH_BYTES) };

export const hashKey = (key) =>
  createHash('sha256')
    .update('no-limit-craft session ' + key)
    .digest('hex');

export class Accounts {
  constructor(sql) {
    this.sql = sql;
    sql.exec(
      'CREATE TABLE IF NOT EXISTS person (account TEXT PRIMARY KEY, name TEXT, low TEXT UNIQUE, salt TEXT, hash TEXT, player INT, made INT)',
    );
    sql.exec('CREATE TABLE IF NOT EXISTS session (key TEXT PRIMARY KEY, account TEXT, made INT)');
    sql.exec('CREATE INDEX IF NOT EXISTS session_account ON session (account)');
    /** what is counted -> { count, until } */
    this.counts = new Map();
  }

  row(query, ...values) {
    return this.sql.exec(query, ...values).toArray()[0] || null;
  }

  // ---- who is it ----

  /** The person with this account id, or null while nobody signed up with it. */
  person(account) {
    return this.row('SELECT * FROM person WHERE account = ?', account);
  }

  /** The person with this user name, or null. Capitals don't matter. */
  named(name) {
    return this.row('SELECT * FROM person WHERE low = ?', lowName(cleanName(name)));
  }

  /** The account that a browser with this key is logged in to, or null. */
  accountOf(key) {
    return this.row('SELECT account FROM session WHERE key = ?', hashKey(key))?.account ?? null;
  }

  // ---- slowing down guessers ----

  count(what, most) {
    const now = Date.now();
    if (this.counts.size > 5000) {
      for (const [key, { until }] of this.counts) {
        if (until < now) {
          this.counts.delete(key);
        }
      }
    }
    const before = this.counts.get(what);
    const entry = before && before.until > now ? before : { count: 0, until: now + WINDOW_MS };
    if (entry.count >= most) {
      throw new Error('too_many');
    }
    entry.count++;
    this.counts.set(what, entry);
    return entry;
  }

  // ---- in and out ----

  newSession(account) {
    const key = randomBytes(24).toString('hex');
    this.sql.exec('INSERT INTO session VALUES (?, ?, ?)', hashKey(key), account, Date.now());
    this.sql.exec(
      `DELETE FROM session WHERE account = ?1 AND key NOT IN
         (SELECT key FROM session WHERE account = ?1 ORDER BY made DESC, rowid DESC LIMIT ${MAX_SESSIONS})`,
      account,
    );
    return key;
  }

  welcome({ account, name, player }) {
    return { key: this.newSession(account), account, name, player };
  }

  /** Put a name and password on the account id that this browser has already. */
  signUp(account, address, wantedName, password, player) {
    const name = cleanName(wantedName);
    if (!NAME.test(name)) {
      throw new Error('bad_name');
    }
    if (!isPassword(password) || password.length < MIN_PASSWORD) {
      throw new Error('bad_password');
    }
    if (this.person(account)) {
      throw new Error('has_account');
    }
    this.count('try ' + address, MAX_TRIES);
    if (this.row('SELECT 1 FROM person WHERE low = ?', lowName(name))) {
      throw new Error('name_taken');
    }
    this.count('new ' + address, MAX_NEW);
    const salt = randomBytes(16).toString('hex');
    const number = Number.isSafeInteger(player) && player > 0 ? player : 1;
    this.sql.exec(
      'INSERT INTO person VALUES (?, ?, ?, ?, ?, ?, ?)',
      ...[account, name, lowName(name), salt, hashPassword(password, salt), number, Date.now()],
    );
    return this.welcome({ account, name, player: number });
  }

  logIn(address, name, password) {
    const low = lowName(cleanName(name));
    if (!NAME.test(low) || !isPassword(password)) {
      throw new Error('wrong');
    }
    this.count('try ' + address, MAX_TRIES);
    const wrong = this.count('name ' + low, MAX_WRONG);
    const person = this.row('SELECT * FROM person WHERE low = ?', low);
    const { salt, hash } = person || NOBODY;
    const isRight = timingSafeEqual(Buffer.from(hashPassword(password, salt)), Buffer.from(hash));
    if (!person || !isRight) {
      throw new Error('wrong');
    }
    wrong.count--;
    return this.welcome(person);
  }

  logOut(key) {
    this.sql.exec('DELETE FROM session WHERE key = ?', hashKey(key));
  }
}
