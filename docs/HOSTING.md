# The game's own web address

The same game runs in two places, and both get every update:

|                                | Claude page                                  | Own address                                                                  |
| ------------------------------ | -------------------------------------------- | ---------------------------------------------------------------------------- |
| Address                        | The private game page                        | `play.nolimitcraft.workers.dev`                                              |
| Who can open it                | People the owner shared the page with        | Anybody                                                                      |
| Runs on                        | Claude's page services                       | Cloudflare, free plan                                                        |
| Friends come in by             | [An invitation by name](features/invites.md) | [A short link, or the public list](features/links-and-public-worlds.md)      |
| Commands the game doesn't know | Ask Claude                                   | Not available, and the game says so                                          |
| Changing it                    | Publish to the page                          | Every push to `main` that passes the tests, once the repository is connected |

A world made at one address isn't at the other. It moves [as a file](features/world-files.md).

## The parts

- `wrangler.jsonc` tells Cloudflare what to run.
- `server/worker.js` answers every page request. It sends `src/index.html` with two lines added (`<base href="/">`, so that `/k7m2qx9d` finds its files, and `<meta name="game-server">`, which is how the game knows where it is), and passes `/live` on to the hub.
- `server/hub.js` is one Durable Object: every open game has a WebSocket to it. It passes messages between players and keeps the online saves in its own SQLite database.
- `server/accounts.js` keeps user names, password hashes and who is logged in.
- `server/friends.js` keeps friends, group chats and mail.
- `server/rules.js` decides who may enter, build and change settings. This is the lock. The browser only shows the same rules.
- In the game, `core/service.js` chooses between Claude's services and this server. `net/cloud.js` is the browser's end of the line and looks to the rest of the game just like Claude's `room`, `db` and `user`.

**Who is who.** The browser makes a secret the first time and keeps it (`no-limit-craft-key`). The account id is a hash of it, so nobody can pretend to be somebody else. [Making an account](features/accounts.md) puts a user name and password on that id, and logging in gives a browser a key for it. Friends with a link can stay without one; clearing their browser's data makes them somebody new.

## Run it on a computer

`npm run dev:server` (needs Node.js; it fetches Cloudflare's tool `wrangler` by itself), then open the address it prints. Saves go to `.wrangler/`. `npm run test:server` tests an owner and three friends on a copy like that. `WRANGLER=<path>` uses a wrangler that is already installed.

## Publish it

**Set up once,** by whoever owns the Cloudflare account (done on 2026-12-26; previews of other branches are turned off, so that unfinished work has no public address):

1. In the Cloudflare dashboard choose the account's `workers.dev` name: `nolimitcraft`.
2. Workers & Pages, Create, import the GitHub repository `no-limit-craft`. The name has to be `play`, there is no build command, and the deploy command is `npx wrangler@4 deploy`. The production branch has to be `release`, not `main` (while creating it, or afterwards under Settings, Build, Branch control).

After that every push to `main` that passes the tests publishes by itself. `npm run deploy` publishes from a computer that is signed in to Cloudflare, without that check.

**Tests first, then release.** `.github/workflows/release.yml` runs every suite in `tests/` on GitHub at each push to `main`. Only if all pass does the branch `release` move to that commit, and Cloudflare publishes `release`. So:

- `main` is the newest work, `release` is what players have. Never push to `release` by hand.
- A suite that fails gets two more tries, because a few checks depend on timing. The run then shows a warning. If it fails three times, players keep the version before; the Actions page of the repository says which check it was. Fix it on `main`, or use Re-run failed jobs there.
- One run at a time: while one is going, only the newest push waits for its turn. Pushes that change only documents are skipped.
- A new file in `tests/` is picked up by itself. Name helpers that are not suites in the workflow.
- The Claude page is not part of this. It is still published by hand (`docs/PLAYBOOK.md`, section 4).

Players who are in a world stay in: their game connects again by itself, and blocks placed meanwhile are sent afterwards.

**Your own domain later:** add the domain to the same Cloudflare account and give it to the Worker under Settings, Domains & Routes. No code changes. Links always show the address the page was opened at. Worlds in the browser belong to the address, so move them as files, or keep both addresses.

## What is free

Cloudflare's free plan, checked in December 2026. The counts start again at midnight UTC. When one is used up, the game's own address stops until then; nothing is charged.

|                       | Free every day | What the game uses                                                                                                               |
| --------------------- | -------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Requests              | 100,000        | One per page. 20 messages from a player count as one, messages to players are free. About 55 hours of play, all players added up |
| Time the hub is awake | 13,000 GB-s    | About 11,000 if somebody is on all day                                                                                           |
| Rows written          | 100,000        | A save writes about a dozen, at most every 20 or 30 seconds                                                                      |
| Storage               | 5 GB in all    | 60 MB for each player and 4 GB in all, set in `server/hub.js`                                                                    |

The game's own files (`/js`, `/css`) are free and without a limit. "About 55 hours" is worked out from how often the game sends, not measured with real players. If it gets tight, send less often in `net/sync.js`, or take the paid plan.

## Limits to know

- 40 players in one world, 600 open games in all, 12 links and 300 returning guests for each world, 60 online worlds for each player.
- Nobody checks the names of public worlds and players for bad words.
- Everything goes through one hub. That is simple, and enough for hundreds of players. For more, give each world its own hub.
- Little that is personal is stored: a user name or nickname, a password hash, the worlds, and [friends, group messages and mail](features/friends.md). Internet addresses are only in memory, to slow down password guessing. Invitation emails are written in the player's own mail app; the server never sees an email address.
