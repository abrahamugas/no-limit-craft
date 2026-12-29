/*
 * The dialog box and the command bar.
 *
 * What: the one pop-up panel that every screen (Items, chest, pause, help) is shown in, and the text
 *   box for typing commands.
 * How: showModal(...elements) replaces the panel's content and shows it; closeModal() hides it and
 *   captures the mouse again. The command bar is a small form: Enter runs the text through
 *   runCommand(), Escape closes it.
 *   Earlier commands are remembered in the store. Tab or the up arrow steps back through them, the
 *   down arrow or Shift+Tab steps forward again.
 *   The Chat button or Y opens the same bar with "Send " in it. Everything written there is a message (net/chat.js).
 *   There it also has the button Voice, if this device can play or record sound (net/voice.js).
 *   Without a keyboard the buttons Last and Close do what Tab and Escape do.
 * Exports: showModal, closeModal, backButton, openCommandBar, openChat, openLastCommand, closeCommandBar,
 *   initCommandBar.
 * Careful: opening either one releases the mouse and forgets held keys, otherwise the player would
 *   keep walking behind the dialog. While a dialog is open in single player the game is paused
 *   (main.js checks #modal); with friends connected it keeps running.
 */
import { $, clamp, el } from '../core/utils.js';
import { G } from '../core/state.js';
import { store, persist } from '../core/storage.js';
import { releaseInput, lockPointer } from '../player/input.js';
import { runCommand } from '../commands/run.js';
import { chatWords, sendChat } from '../net/chat.js';
import { canTalk, joinVoice, leaveVoice, voiceIsOn } from '../net/voice.js';
import { translateForTouch } from './touch-words.js';

const HISTORY_LENGTH = 50;

/** How many commands back the bar is showing; 0 is the new one being typed. */
let stepsBack = 0;
/** The bar was opened to write to the other players. */
let chatting = false;

export function showModal(...content) {
  document.exitPointerLock?.();
  releaseInput();
  translateForTouch(content);
  const panel = $('modal').firstElementChild;
  panel.replaceChildren(...content);
  panel.scrollTop = 0;
  $('modal').hidden = false;
  panel.querySelector('button')?.focus();
}

export function closeModal() {
  $('modal').hidden = true;
  lockPointer();
}

export const backButton = () =>
  el('button', { className: 'go', onclick: closeModal, textContent: 'Back to game' });

/** What Enter would send to the other players, or null when it is a command. */
const messageIn = (text) => (chatting ? text.replace(/^\s*send\b[\s:,]*/i, '') : chatWords(text));

function labelButton() {
  $('say').querySelector('button').textContent = messageIn($('cmd').value) === null ? 'Do it' : 'Send';
}

function openBar(text) {
  if (!G.on) {
    return;
  }
  document.exitPointerLock?.();
  $('say').hidden = false;
  $('cmd').value = text;
  stepsBack = 0;
  labelButton();
  $('cmd').focus();
}

export function openCommandBar() {
  chatting = false;
  $('say-last').hidden = false;
  $('say-voice').hidden = true;
  openBar('');
}

/** The Chat button, or Y. */
export function openChat() {
  chatting = true;
  $('say-last').hidden = true;
  openBar('Send ');
  offerVoice();
}

async function offerVoice() {
  $('say-voice').textContent = voiceIsOn() ? 'Stop voice' : 'Voice';
  $('say-voice').hidden = !((await canTalk()) && chatting);
}

function browseHistory(direction) {
  if (chatting) {
    // An old command would go out as a message.
    return;
  }
  const history = store.history || [];
  stepsBack = clamp(stepsBack + direction, 0, history.length);
  $('cmd').value = stepsBack ? history[history.length - stepsBack] : '';
  labelButton();
}

/** Tab in the game: open the bar with the last command filled in. */
export function openLastCommand() {
  openCommandBar();
  browseHistory(1);
}

function remember(text) {
  const history = (Array.isArray(store.history) ? store.history : []).filter((old) => old !== text);
  store.history = [...history, text].slice(-HISTORY_LENGTH);
  persist();
}

function hideBar() {
  $('say').hidden = true;
  $('cmd').blur();
}

export function closeCommandBar() {
  hideBar();
  lockPointer();
}

export function initCommandBar() {
  $('say').onsubmit = (event) => {
    event.preventDefault();
    const text = $('cmd').value.trim();
    const message = messageIn(text);
    closeCommandBar();
    if (message !== null) {
      // Pressing Enter without writing anything only closes the bar.
      if (message || !chatting) {
        sendChat(message);
      }
    } else if (text) {
      remember(text);
      runCommand(text);
    }
  };
  $('say-last').onclick = () => {
    browseHistory(1);
    $('cmd').focus();
  };
  $('say-close').onclick = closeCommandBar;
  $('say-voice').onclick = () => {
    $('say-voice').blur();
    if (voiceIsOn()) {
      closeCommandBar();
      leaveVoice();
    } else {
      // The mouse stays free, to answer when the browser asks about the microphone.
      hideBar();
      joinVoice();
    }
  };
  $('cmd').oninput = labelButton;
  $('cmd').onkeydown = (event) => {
    const back = event.code === 'ArrowUp' || (event.code === 'Tab' && !event.shiftKey);
    const forward = event.code === 'ArrowDown' || (event.code === 'Tab' && event.shiftKey);
    if (back || forward) {
      event.preventDefault();
      browseHistory(back ? 1 : -1);
    }
  };
}
