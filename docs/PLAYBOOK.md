# No Limit Craft playbook

How any team picks up, changes and hands over this game. Read this first, then the newest file in `docs/handoffs/`.

## 1. Where everything is

| What                                    | Where                                                                                                                             |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Working code and documents              | `no-limit-craft` in the project's shared files, until the Mac copy exists                                                         |
| Where it should live                    | `no-limit-craft` inside the `code` folder on the owner's computer. Not copied yet                                                 |
| Live game                               | The private game page. Ask the owner for the link (always update this page, never make a new one)                                 |
| Live game for everybody                 | `play.nolimitcraft.workers.dev`, see `docs/HOSTING.md`. The newest handoff says whether it is on                                  |
| Full change history                     | `history.bundle` in the project's shared files, not in this repository. Restore it with `git clone history.bundle no-limit-craft` |
| How the code fits together              | `docs/ARCHITECTURE.md`                                                                                                            |
| What each feature does and how it works | `docs/features/`, one file per feature area                                                                                       |
| Answers behind each feature             | `docs/requests/` in the project's shared files, one file per request. Left out of this repository because it is public            |
| Daily handoffs                          | `docs/handoffs/YYYY-MM-DD.md`                                                                                                     |

If the copies disagree, the newest handoff says which one is current.

## 2. Rules that never change

- **Look:** blocky and pixelated by default, with a realistic mode in Settings. Blocks and weapons look lifelike, not like plastic cartoons.
- **Original:** names, creatures, suits and art are our own. Don't copy Minecraft or any other brand.
- **Ranks,** highest to lowest: headmaster, operator, member, visitor. Only the person who made the world can be headmaster, and only they choose operators. Visitors can only open doors. Members need permission to use commands.
- **One player per power:** in each world no two operators, members or visitors can have the same power. The headmaster can have any. This also covers every power added later.
- **Two powers each, for good:** everybody but the headmaster has at most two powers and can't switch them. The headmaster can have any number and can switch anybody's.
- **Commands** work in plain words, like "have zombies move towards me".
- **No setup:** the game runs in the browser. Players never install anything.
- **Old worlds keep working.** Never renumber blocks or change the `wobblewild` save key. Add a conversion step if the save shape has to change.

## 3. Feature request process

Every new feature starts with questions. Bug fixes and small corrections to a feature that already exists can skip to step 5.

1. **Write the request down** in the owner's own words in a new file, `docs/requests/YYYY-MM-DD-short-name.md` in the project's shared files (never in this public repository), using the template below.
2. **List the open questions.** Look for gaps in these areas, and drop any question the request, this playbook or an earlier answer already settles:
   - What the player sees and does, step by step
   - Who can use it: which ranks, and which game modes
   - Limits: how long, how many, how strong, and what stops it
   - Multiplayer: what friends see, and who is in charge of it
   - Commands: the plain words that should trigger it
   - Look and sound, in both graphics modes
   - What happens to worlds that are already saved
   - What is not part of this request
3. **Ask one question at a time.**
   - Each question is multiple choice, with 2 to 4 options to select.
   - Say what happens with each option, and mark the one you recommend.
   - Always leave room for the owner to type their own answer or add context.
   - Wait for the answer before asking the next question. Let each answer shape the next one.
   - Ask the question that changes the most first, and stop when nothing important is open.
4. **Read back the plan** in a few sentences: what will be built, and what won't. Save the answers in the request file.
5. **Build it** in the module it belongs to, and add a test.
6. **Test it** (section 4), then update the live page.
7. **Document it** in `docs/features/`, and list it in that day's handoff.

While waiting for an answer, work on parts that no answer could change. Anything built on a guess must be easy to undo, and the handoff must say it was a guess.

### Request template

```markdown
# <Feature name>

- Asked on:
- Status: asking / ready to build / built / live

## In the owner's words

## Questions and answers

1. <Question>
   - Options: <A> / <B> / <C>
   - Recommended:
   - Answer, with any added context:

## Plan

## Not included
```

## 4. Before updating the live game

1. Run the tests: `npm test`, `npm run test:features`, `npm run test:eye`, `npm run test:gloomroot`, `npm run test:mimic`, `npm run test:switching`, `npm run test:snowcrown`, `npm run test:realm`, `npm run test:school`, `npm run test:singularity`, `npm run test:alchemy`, `npm run test:powers`, `npm run test:multiplayer`, `npm run test:invites`, `npm run test:away`, `npm run test:files`, `npm run test:server` and `npm run test:owners`. All must pass.
2. Play it for a few minutes in both graphics modes, and try the new feature.
3. Open a world saved by the previous version and check that nothing is missing.
4. For anything multiplayer, check with two players. If that wasn't possible, say so in the handoff.
5. Publish to the existing page, then open it once to make sure it starts.
6. Merge the finished work into `main` on GitHub and push it, every time. GitHub then runs every test again and, if all pass, releases the version to the game's own address (`docs/HOSTING.md`). Look at the result on the repository's Actions page, then open that address once too. The owner runs `git pull` to get it, so `main` must always start.

## 5. Handoffs

Leave one on every day that had work. The owner may also ask for one when usage is running low. Then stop building, get the code to a state that starts, and write the handoff first.

Write it so someone who has never seen the project can continue. Say what was tested and what wasn't. Never call something done if it wasn't tried.

### Handoff template

```markdown
# Handoff: YYYY-MM-DD

## What changed

## What's unfinished

(Include half-built parts, known bugs, and choices still waiting on the owner.)

## What's next

(In order, most important first.)

## Where the files are

(Code folder, live page version, and which copy is the newest.)

## Tested

(What was run, the result, and what was not tested.)
```
