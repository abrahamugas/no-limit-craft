/*
 * What the page that the game runs on can do for it.
 *
 * What: live rooms, online saves, accounts, asking Claude and saving files, wherever the game is hosted.
 * How: on the Claude page these come from `window.claude.use(name)`. At the game's own web address they come
 *   from net/cloud.js, which has `room`, `db` and `user` in the same shape and adds `worlds` (links, public
 *   worlds and blocking), but no `sample`: nobody can ask Claude there. In other places, such as
 *   `npm run dev`, there is nothing and useService() gives null.
 * Exports: useService, hasServices, isOwnAddress, canAskClaude.
 * Careful: a service can be missing even when hasServices() is true. Always handle null.
 */
import { cloudService, isCloud } from '../net/cloud.js';

/** Is this the game's own web address, with invite links and public worlds? */
export const isOwnAddress = () => isCloud;
export const hasServices = () => isCloud || !!window.claude?.use;
export const canAskClaude = () => !isCloud && !!window.claude?.use;

export async function useService(name) {
  if (isCloud) {
    return cloudService(name);
  }
  return (await window.claude?.use?.(name)) || null;
}
