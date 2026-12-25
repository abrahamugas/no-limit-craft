/*
 * Sound effects.
 *
 * What: short synthesised beeps; there are no audio files.
 * How: tone() plays one oscillator that slides from one pitch to another and fades out.
 * Exports: tone, resumeAudio.
 * Careful: browsers only allow sound after a user gesture, so the AudioContext is created lazily and
 *   resumeAudio() is called from the first pointer press. Every failure is swallowed: sound is optional.
 */
import { G } from './state.js';

let audioContext;

export function tone(frequency, seconds = 0.1, wave = 'square', endFrequency = frequency) {
  if (!G.set.sound) {
    return;
  }
  try {
    audioContext = audioContext || new AudioContext();
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    const now = audioContext.currentTime;
    oscillator.type = wave;
    oscillator.frequency.setValueAtTime(frequency, now);
    oscillator.frequency.exponentialRampToValueAtTime(endFrequency, now + seconds);
    gain.gain.setValueAtTime(0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + seconds);
    oscillator.connect(gain).connect(audioContext.destination);
    oscillator.start();
    oscillator.stop(now + seconds);
  } catch (error) {
    // Sound is optional.
  }
}

export function resumeAudio() {
  if (audioContext) {
    audioContext.resume();
  }
}
