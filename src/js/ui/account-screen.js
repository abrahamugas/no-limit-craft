/*
 * The login page, and who is logged in.
 *
 * What: the first page at the game's own web address: log in, or make an account. On the start page, the name of
 *   the player with a button to log out.
 * How: drawLogin() builds one form that serves both; net/account.js talks to the server and loads the page again
 *   when it worked. A browser that has worlds from before there were accounts starts on "Make an account",
 *   because signing up there keeps them. Friends who came by link find the way back to those worlds here.
 * Exports: drawLogin, drawWho.
 * Careful: the names and autocomplete values of the fields are what password managers look for.
 */
import { $, el } from '../core/utils.js';
import { store } from '../core/storage.js';
import { isLoggedIn, logIn, logOut, signUp, userName } from '../net/account.js';
import { showTab } from './menu.js';

/** Is the form for making an account? null: not chosen yet. */
let isSigningUp = null;

const worldCount = (count) => (count === 1 ? '1 world' : `${count} worlds`);

export function drawLogin() {
  const count = store.worlds.length;
  isSigningUp ??= count > 0 && !userName();
  const isNew = isSigningUp;
  const say = el('p', { role: 'alert', className: 'problem' });
  const name = el('input', {
    ...{ name: 'username', required: true, maxLength: 16, value: userName(), autocomplete: 'username' },
    ...{ autocapitalize: 'none', spellcheck: false },
  });
  const password = el('input', {
    ...{ name: 'password', type: 'password', required: true, maxLength: 100 },
    autocomplete: isNew ? 'new-password' : 'current-password',
  });
  const show = el('button', {
    type: 'button',
    textContent: 'Show',
    'aria-pressed': false,
    'aria-label': 'Show the password',
    onclick() {
      const isShown = password.type === 'text';
      password.type = isShown ? 'password' : 'text';
      show.setAttribute('aria-pressed', !isShown);
    },
  });
  const send = el('button', { className: 'go', textContent: isNew ? 'Make account' : 'Log in' });
  const form = el(
    'form',
    {
      className: 'form',
      async onsubmit(event) {
        event.preventDefault();
        send.disabled = true;
        say.textContent = '';
        say.textContent = await (isNew ? signUp : logIn)(name.value, password.value);
        send.disabled = false;
      },
    },
    el('h2', { textContent: isNew ? 'Make an account' : 'Log in' }),
    ...(isNew && count
      ? [el('p', { textContent: `The ${worldCount(count)} on this computer will be in your account.` })]
      : []),
    el('label', {}, 'User name', name),
    ...(isNew
      ? [el('small', { textContent: 'Other players see this name, so don\u2019t use your real one.' })]
      : []),
    el('label', {}, 'Password', el('div', { className: 'secret' }, password, show)),
    ...(isNew
      ? [
          el('small', {
            textContent:
              'At least 8 characters. Write it down: a forgotten password can\u2019t be recovered.',
          }),
        ]
      : []),
    say,
    send,
  );
  const other = el('button', {
    type: 'button',
    className: 'plain',
    textContent: isNew ? 'I have an account already' : 'New here? Make an account',
    onclick() {
      isSigningUp = !isNew;
      drawLogin();
    },
  });
  const friends = el('button', {
    type: 'button',
    className: 'plain',
    'data-tab': 'join',
    textContent: 'Go to a friend\u2019s world',
    onclick: () => showTab('join'),
  });
  $('t-login').replaceChildren(form, other, ...(store.invites?.length ? [friends] : []));
}

/** The name of the player and the way out, at the bottom of the start page. */
export function drawWho() {
  if (!isLoggedIn()) {
    $('who').replaceChildren();
    return;
  }
  const say = el('p', { role: 'alert', className: 'problem' });
  let isSure = false;
  const out = el('button', {
    textContent: 'Log out',
    async onclick() {
      out.disabled = true;
      out.textContent = 'Saving\u2026';
      const problem = await logOut(isSure);
      isSure = !!problem;
      say.textContent = problem;
      out.disabled = false;
      out.textContent = problem ? 'Log out anyway' : 'Log out';
    },
  });
  $('who').replaceChildren(el('b', { textContent: userName() }), out, say);
}
