/*
 * The game at its own web address (Cloudflare Workers).
 *
 * What: sends the game page, also for invite links, and passes live connections to the hub.
 * How: /live is the WebSocket of server/hub.js. "/" and "/<invite code>" are both src/index.html with a
 *   <meta name="game-server"> added, which is how src/js/net/cloud.js knows that it runs here. All other
 *   files come straight from src/ without this program (wrangler.jsonc).
 * Exports: the Worker and the Hub class.
 * Careful: one hub serves everybody. That keeps it simple and inside the free plan, and is meant for dozens of
 *   players at a time, not thousands.
 */
import { CODE } from './rules.js';

export { Hub } from './hub.js';

const PAGE_HEADERS = {
  'content-type': 'text/html; charset=utf-8',
  'cache-control': 'no-cache',
  // An invite link must not leak to other sites or to search engines.
  'referrer-policy': 'no-referrer',
  'x-robots-tag': 'noindex',
  'x-content-type-options': 'nosniff',
  'content-security-policy': "frame-ancestors 'none'",
};

async function sendPage(request, env) {
  const page = await env.ASSETS.fetch(new Request(new URL('/index.html', request.url)));
  const changed = new HTMLRewriter()
    .on('head', {
      element(head) {
        head.prepend('<base href="/" /><meta name="game-server" content="/live" />', { html: true });
      },
    })
    // The share button of the Claude page.
    .on('claude-share', {
      element(button) {
        button.remove();
      },
    })
    .transform(page);
  return new Response(changed.body, { headers: PAGE_HEADERS });
}

export default {
  async fetch(request, env) {
    const { pathname, origin } = new URL(request.url);
    if (pathname === '/live') {
      if (request.headers.get('upgrade') !== 'websocket') {
        return new Response('Expected a WebSocket.', { status: 426 });
      }
      // Other websites may not use a visitor's browser to connect here.
      if (request.headers.get('origin') !== origin) {
        return new Response('Wrong origin.', { status: 403 });
      }
      return env.HUB.get(env.HUB.idFromName('hub')).fetch(request);
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('Not allowed.', { status: 405 });
    }
    const code = pathname.slice(1);
    if (pathname === '/' || pathname === '/index.html' || CODE.test(code)) {
      return sendPage(request, env);
    }
    return new Response('There is nothing here.', { status: 404 });
  },
};
