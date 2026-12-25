/*
 * `npm run dev`: play the game on your own computer.
 *
 * What: serves src/ at a fixed local address until you press Control and C.
 * How: plain Node with nothing to install. index.html loads three.js from a CDN; here that address is
 *   swapped for vendor/three.min.js. Files are never cached, so refresh the page to see a change.
 * Careful: browsers keep saved worlds per address, port included. That is why a busy port stops with
 *   a message instead of quietly moving to another one, where the worlds would seem to be gone.
 *   It listens on 127.0.0.1 only, so other computers cannot reach it.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'src');
const THREE_LOCAL = '/vendor/three.min.js';
const THREE_CDN = /https:\/\/cdn\.jsdelivr\.net\/npm\/three@[^"]+/;
const PORT = Number(process.env.PORT) || 5173;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
};

/** The file for a web address, or null when it is missing or outside src/. */
function findFile(address) {
  try {
    const urlPath = decodeURIComponent(new URL(address, 'http://localhost').pathname);
    if (urlPath === THREE_LOCAL) {
      return path.join(ROOT, THREE_LOCAL);
    }
    const file = path.join(SRC, urlPath === '/' ? 'index.html' : urlPath);
    return file.startsWith(SRC + path.sep) && fs.statSync(file).isFile() ? file : null;
  } catch (error) {
    return null;
  }
}

const server = http.createServer((request, response) => {
  const file = findFile(request.url);
  if (!file) {
    response.writeHead(404);
    response.end('not found');
    return;
  }
  let body = fs.readFileSync(file);
  if (file === path.join(SRC, 'index.html')) {
    body = body.toString().replace(THREE_CDN, THREE_LOCAL);
  }
  response.writeHead(200, {
    'content-type': MIME[path.extname(file)] || 'application/octet-stream',
    'cache-control': 'no-store',
  });
  response.end(body);
});

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.error(`\nPort ${PORT} is already in use. The game may be running in another Terminal window.`);
    console.error(`Try http://localhost:${PORT} in your browser, or close the other window and start again.\n`);
  } else {
    console.error(error.message);
  }
  process.exit(1);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`\nNo Limit Craft is running. Open http://localhost:${PORT} in your browser.`);
  console.log('Keep this window open while you play. Press Control and C to stop.\n');
});
