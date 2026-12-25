# No Limit Craft

A multiplayer block world that runs in the browser with no setup.

- **Play:** the game page is private. Ask the owner for the link.
- **Run it on your computer:** see below
- **Continue the work:** read `docs/PLAYBOOK.md`, then the newest file in `docs/handoffs/`
- **Understand the code:** `docs/ARCHITECTURE.md` and `docs/features/`

`src/` is the game, exactly as it is on the live page. `tests/` checks it. `_released/` is the version from before the split, kept for reference.

## Run it on your computer

1. Install [Node.js](https://nodejs.org) (the LTS version).
2. Get the code: `git clone -b main https://github.com/abrahamugas/no-limit-craft.git`
3. In a terminal, go to the new folder and run `npm run dev`. There is no need to run `npm install`.
4. Open http://localhost:5173 in your browser. Press Control and C in the terminal to stop.

**To update:** `main` always has the newest version. Run `git pull` in the folder, then refresh the browser.

Two things work only on the hosted game page: playing with friends, and asking Claude for commands the game doesn't know. Worlds are saved in the browser separately for each address, so worlds from the game page don't appear here.
