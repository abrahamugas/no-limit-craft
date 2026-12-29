/*
 * Shared test plumbing: a tiny static file server and a headless browser page.
 *
 * What: serves a folder of the repository over http on a free port and opens it in Chromium.
 * How: no dependencies beyond Playwright, which is preinstalled (never `npm install` it). The page's
 *   request for three.js on the CDN is answered from vendor/three.min.js so tests run offline; other
 *   outside requests (fonts) are dropped. Math.random and Date.now are replaced by seeded, repeatable
 *   versions, and requestAnimationFrame and setInterval are silenced so that only explicit step(dt)
 *   calls move time. window.__said records every message the game shows the player.
 *   NLC_PAINT=no runs a suite without painting, about five times faster; GitHub does that. tests/paints.mjs always paints.
 * Exports: ROOT, serve, openGame, openTab, openMore, signUp, logIn.
 * Careful: headless WebGL is software rendered and slow, which is why tests never wait for frames.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
};

/** Serve ROOT/<folder> on a free local port. Returns { url, close }. */
export function serve(folder) {
  const base = path.join(ROOT, folder);
  const server = http.createServer((request, response) => {
    const urlPath = decodeURIComponent(new URL(request.url, 'http://x').pathname);
    const file = path.join(base, urlPath === '/' ? 'index.html' : urlPath);
    if (!file.startsWith(base) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      response.writeHead(404);
      response.end('not found');
      return;
    }
    response.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
    response.end(fs.readFileSync(file));
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      resolve({
        url: `http://127.0.0.1:${server.address().port}/`,
        close: () => new Promise((done) => server.close(done)),
      });
    });
  });
}

/**
 * Runs in the page before any game code: everything works as always and shaders are still compiled, but nothing is
 * painted. The many small calls that only prepare the painting go too: with three players on one computer they
 * alone can hold up the games for seconds.
 */
function noPainting() {
  const isPainting =
    /^(draw|clear$|buffer(Sub)?Data$|tex|generateMipmap$|uniform\d|uniformMatrix|bind(Buffer|Texture|VertexArray)$|useProgram$|activeTexture$|vertexAttrib|(en|dis)able|depth|stencil|color|blend|cull|frontFace$|polygon|scissor$|viewport$|pixelStorei$)/;
  for (const kind of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
    for (const name of Object.getOwnPropertyNames(kind?.prototype || {})) {
      if (
        isPainting.test(name) &&
        typeof Object.getOwnPropertyDescriptor(kind.prototype, name).value === 'function'
      ) {
        kind.prototype[name] = () => {};
      }
    }
  }
}

/** Runs in the page before any game code. `realTime` leaves the frame loop and timers running. */
function deterministicPage(realTime) {
  let state = 12345;
  const seeded = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  Math.random = seeded;
  window.__reseed = (seed) => {
    state = seed >>> 0;
  };
  let clock = 1700000000000;
  Date.now = () => (clock += 1000);
  // Playwright moves the mouse before it clicks. If the game has just caught the mouse, that would turn the player.
  for (const name of ['movementX', 'movementY']) {
    Object.defineProperty(MouseEvent.prototype, name, { get: () => 0 });
  }
  if (!realTime) {
    window.requestAnimationFrame = () => 0;
    // Autosave and network timers run on wall-clock time, which would make runs differ. Tests save explicitly.
    window.setInterval = () => 0;
  }
  // Messages vanish from the screen after seven real seconds, so keep our own record of each one.
  window.__said = [];
  new MutationObserver((records) => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (node.parentElement && node.parentElement.id === 'log') {
          window.__said.push(node.textContent);
        }
      }
    }
  }).observe(document, { childList: true, subtree: true });
}

/** Open a page of the start menu, from whichever page is showing. */
export async function openTab(page, name) {
  const button = `[data-tab="${name}"]:visible`;
  if (name === 'play' ? await page.isVisible(button) : !(await page.isVisible(button))) {
    await page.click('[data-tab="play"]');
  }
  if (name !== 'play') {
    await page.click(button);
  }
}

/** Show "Save to file" and "Delete" of the first world in the list. */
export const openMore = (page) => page.click('#worlds .w:first-of-type .dots, #worlds .w .dots');

async function sendLogin(page, name, password, isNew) {
  const send = isNew ? 'Make account' : 'Log in';
  if (!(await page.isVisible(`#t-login button.go:text-is("${send}")`))) {
    await page.click('#t-login button.plain >> nth=0');
  }
  await page.fill('#t-login [name="username"]', name);
  await page.fill('#t-login [name="password"]', password);
  await page.click('#t-login button.go');
}

/** At the game's own web address: get past the login page. */
export async function signUp(page, name, password) {
  await sendLogin(page, name, password, true);
  await page.waitForSelector('#who b', { timeout: 60000 });
}
export async function logIn(page, name, password) {
  await sendLogin(page, name, password, false);
  await page.waitForSelector('#who b', { timeout: 60000 });
}

/**
 * Open the game served from `folder`. Returns { browser, page, errors, close }.
 * `errors` collects uncaught page errors and console errors (blocked fonts are ignored).
 * Options: realTime keeps the frame loop and timers running (needed for multiplayer);
 * site is a running server ({ url, close }) to use instead of serving `folder`, path an address on it;
 * paint always paints, whatever NLC_PAINT says;
 * touch is a device with a touch screen and no mouse, such as an iPad;
 * args are more switches for the browser, such as a pretended microphone;
 * beforeLoad(page) runs before the game is loaded, to add scripts or bindings.
 */
export async function openGame(
  folder,
  {
    width = 960,
    height = 600,
    realTime = false,
    paint = false,
    touch = false,
    args = [],
    beforeLoad,
    site: other,
    path: start = '',
  } = {},
) {
  const site = other || (await serve(folder));
  const browser = await chromium.launch({
    args: [
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist',
      ...args,
    ],
  });
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch });
  const page = await context.newPage();
  // Suites choose short timeouts for clicks. Loading the page again takes longer on a slow computer.
  page.setDefaultNavigationTimeout(60000);
  const errors = [];
  page.on('pageerror', (error) => errors.push('pageerror: ' + error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' && !/Failed to load resource|ERR_/.test(message.text())) {
      errors.push('console: ' + message.text());
    }
  });
  await page.route('**/*', (route) => {
    const url = route.request().url();
    if (url.startsWith(site.url)) {
      return route.continue();
    }
    if (/cdn\.jsdelivr\.net\/npm\/three@/.test(url)) {
      return route.fulfill({ path: path.join(ROOT, 'vendor/three.min.js'), contentType: 'text/javascript' });
    }
    return route.abort();
  });
  await page.addInitScript(deterministicPage, realTime);
  if (process.env.NLC_PAINT === 'no' && !paint) {
    await page.addInitScript(noPainting);
  }
  if (beforeLoad) {
    await beforeLoad(page);
  }
  await page.goto(site.url + start, { waitUntil: 'load' });
  return {
    browser,
    page,
    errors,
    site,
    async close() {
      await browser.close();
      await site.close();
    },
  };
}
