/*
 * Small helpers used everywhere.
 *
 * What: maths, random, DOM and colour helpers with no game knowledge.
 * How: plain functions. rnd() and pick() use Math.random, so tests can seed that one function.
 * Exports: $, clamp, rnd, pick, el, makeCanvas, shade, lighten.
 * Careful: el() sets a DOM property when the element has one of that name and an attribute otherwise,
 *   which is why callers can pass both `textContent` and `aria-pressed` in the same object.
 */
export const $ = (id) => document.getElementById(id);

export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export const rnd = (min, max) => min + Math.random() * (max - min);

export const pick = (list) => list[Math.floor(Math.random() * list.length)];

/** Build a DOM element: el('button', { textContent: 'Hi', onclick }, child1, child2). */
export function el(tag, props = {}, ...children) {
  const element = document.createElement(tag);
  for (const key in props) {
    if (key in element) {
      element[key] = props[key];
    } else {
      element.setAttribute(key, props[key]);
    }
  }
  element.append(...children);
  return element;
}

export function makeCanvas(width, height = width) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

/** Darken (amount below 0) or lighten (amount above 0) a "#rrggbb" colour; returns "rgb(r,g,b)". */
export function shade(hex, amount) {
  const number = parseInt(hex.slice(1), 16);
  const channel = (value) =>
    clamp(Math.round(amount < 0 ? value * (1 + amount) : value + (255 - value) * amount), 0, 255);
  return `rgb(${channel(number >> 16)},${channel((number >> 8) & 255)},${channel(number & 255)})`;
}

/** Add a fixed 30 to each channel of a "#rrggbb" colour; returns "#rrggbb". */
export function lighten(hex) {
  const channels = [1, 3, 5].map((start) =>
    Math.min(255, parseInt(hex.slice(start, start + 2), 16) + 30)
      .toString(16)
      .padStart(2, '0'),
  );
  return '#' + channels.join('');
}
