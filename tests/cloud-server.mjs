/*
 * A copy of the game's own server for tests, with an empty database in a temporary folder.
 *
 * What: runs server/ in Cloudflare's own local runtime.
 * How: startCloud() starts `wrangler dev` on a free port. WRANGLER may name an installed wrangler; otherwise npx
 *   fetches it. Returns { url, data the folder, start, stop }; start and stop restart it with the same database.
 * Exports: startCloud.
 * Careful: this is a helper, not a suite, so .github/workflows/release.yml leaves it out by name.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { ROOT } from './harness.mjs';

const freePort = () =>
  new Promise((resolve) => {
    const probe = net.createServer().listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });

export async function startCloud() {
  const port = await freePort();
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'nlc-server-'));
  const [program, ...first] = (process.env.WRANGLER || 'npx --yes wrangler@4').split(' ');
  const options = ['dev', '--ip', '127.0.0.1', '--port', port, '--persist-to', data].map(String);
  let server = null;
  async function start() {
    server = spawn(program, [...first, ...options], { cwd: ROOT, detached: true, stdio: 'pipe' });
    let output = '';
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('The server did not start:\n' + output)), 90000);
      const read = (text) => {
        output += text;
        if (/Ready on/.test(output)) {
          clearTimeout(timer);
          resolve();
        }
      };
      server.stdout.on('data', read);
      server.stderr.on('data', read);
    });
  }
  async function stop() {
    const over = new Promise((resolve) => server.on('close', resolve));
    process.kill(-server.pid, 'SIGTERM');
    await over;
  }
  await start();
  return { url: `http://127.0.0.1:${port}/`, data, start, stop };
}
