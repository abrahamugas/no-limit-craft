/*
 * The small panel that shows while your voice chat is on.
 *
 * What: Mute and Stop voice, and everybody you talk with. A name lights up while they speak; pressing it stops you
 *   hearing them.
 * How: net/voice.js calls drawVoice() with its state four times a second. The buttons are only built again when
 *   somebody came, went or was muted, so that a press never lands on a button that is just being replaced.
 * Exports: drawVoice.
 * Careful: a button gives the focus back after a press, or Space would press it again instead of jumping.
 */
import { $, el } from '../core/utils.js';
import { leaveVoice, toggleMic, toggleSilence } from '../net/voice.js';

const NOTES = { connecting: ' (connecting)', stuck: ' (can\u2019t connect)', muted: ' (muted)', on: '' };

let shown = '';

const button = (textContent, press, more = {}) =>
  el('button', {
    ...{ type: 'button', textContent, ...more },
    onclick(event) {
      event.currentTarget.blur();
      press();
    },
  });

/** state is voiceState() from net/voice.js, or null when voice is off. */
export function drawVoice(state) {
  const panel = $('voice');
  panel.hidden = !state;
  if (!state) {
    shown = '';
    panel.replaceChildren();
    return;
  }
  const { mic, others } = state;
  const looks = JSON.stringify([mic, others.map(({ loud, ...rest }) => rest)]);
  if (looks !== shown) {
    shown = looks;
    const own = { on: 'You', muted: 'You (muted)', none: 'You (only listening)' }[mic];
    panel.replaceChildren(
      el(
        'div',
        { className: 'row' },
        mic === 'none' ? '' : button(mic === 'muted' ? 'Unmute' : 'Mute', toggleMic),
        button('Stop voice', leaveVoice),
      ),
      el('span', { className: 'talker', textContent: own }),
      ...others.map(({ id, name, state: theirs, silenced }) =>
        button(name + (silenced ? ' (silenced by you)' : NOTES[theirs]), () => toggleSilence(id), {
          className: 'talker',
          title: silenced ? 'Hear them again' : 'Stop hearing them',
          'aria-pressed': silenced,
        }),
      ),
    );
  }
  const louds = [state.loud, ...others.map(({ loud, silenced }) => loud && !silenced)];
  [...panel.querySelectorAll('.talker')].forEach((talker, i) => talker.classList.toggle('loud', louds[i]));
}
