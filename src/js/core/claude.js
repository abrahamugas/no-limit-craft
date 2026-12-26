/*
 * Asking Claude a question.
 *
 * What: sends one prompt and gives back the JSON answer.
 * How: this only works where the page is given the `sample` service (core/service.js), which is the Claude page.
 *   Everywhere else, such as `npm run dev`, the answer is { missing: true } at once. When Claude is there but
 *   doesn't answer (a limit, no permission, no connection) it is { failed: true }, otherwise { value }.
 * Exports: askForJson.
 * Careful: the value is untrusted. Whoever asks must check every field before using it.
 */
import { canAskClaude, useService } from './service.js';

const FIND_MS = 4000;

export async function askForJson(prompt) {
  if (!canAskClaude()) {
    return { missing: true };
  }
  let sampler = null;
  try {
    sampler = await Promise.race([
      useService('sample'),
      new Promise((resolve) => setTimeout(() => resolve(null), FIND_MS)),
    ]);
  } catch (error) {
    // Not available in this view.
  }
  if (!sampler) {
    return { missing: true };
  }
  try {
    return { value: await sampler.json(prompt) };
  } catch (error) {
    return { failed: true };
  }
}
