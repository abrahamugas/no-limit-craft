# How the code fits together

The game is plain JavaScript modules, HTML and CSS. There is no build step: the files in `src/` are the files on the live page. The only library is three.js r147, loaded from a CDN as the global `THREE`.

Every source file starts with a comment that says what it does, how it works, what it exports and what to be careful about. Keep that comment true when you change the file.

## One frame

`main.js` runs `step(dt)` every animation frame:

1. Take in queued creature spawns, and update powers, the energy eye and any school challenge.
2. Move the player (`player/movement.js`).
3. Host or single player: move creatures and shots. Friends glide towards what the host sent.
4. Rebuild a few changed chunks, at most about 7 ms per frame.
5. Draw the world, then draw the hand on top in its own scene. That is why a weapon can't sink into blocks.

## Shared state

`core/state.js` holds the only shared objects:

- `G`: the running game (mode, rank, time, settings)
- `P`: the local player (position, health, items, powers)
- `W`: the block world (blocks, edits, moss, dimension, sites)
- `E`: creatures and shots
- `S`: the view (graphics mode, energy eye target)
- `NET`: the link to friends

## Blocks and worlds

- A world is a grid of block numbers. The middle of a new world is 384 x 80 x 384 and always in memory. The land goes on around it to 3840 x 3840, 100 times the ground, and is made in pieces of 16 x 16 when somebody comes near (`world/far-land.js`). See [the big world](features/big-world.md). The oldest worlds have a middle of 96 x 48 x 96 without school, castles or camps, and land around it to 960 x 960.
- Above the land there are 500 blocks of sky to build in, and below it 200 blocks of rock (`world/tall-land.js`). See [the tall world](features/tall-world.md).
- Only the seed and the player's changes are saved. The land is generated again on loading, so **changing terrain or landmark code changes the land in worlds that already exist**.
- Block numbers: 1 to about 60 original blocks, then player-invented blocks up to 255, special blocks from 256, the block library from 400. Never renumber.
- Everything is saved in the browser under the key `wobblewild`. Never rename it, or players lose their worlds. A world saves home in its own fields and other dimensions in `dims`.

## Playing with friends

One player hosts. The host owns the world, moves creatures and decides what each rank may do. Friends send requests and the host checks each one (`net/messages.js`). The link uses the Claude page's `room` service, or our own server at the game's own address ([HOSTING.md](HOSTING.md)); `core/service.js` chooses. Most tests use `tests/fake-room.mjs`, and `tests/server.mjs` the real server.

## Tests

| Command                          | What it checks                                                                                     |
| -------------------------------- | -------------------------------------------------------------------------------------------------- |
| `npm run dev`                    | Nothing: it runs the game at http://localhost:5173 (`tools/dev.mjs`)                               |
| `npm test`                       | Starting, commands, ranks, modes, screens, saving, old worlds                                      |
| `npm run test:big-world`         | The land around the middle, old land unchanged, saves, landmarks far out                           |
| `npm run test:tall`              | Building 500 blocks higher, digging 200 deeper, saves, memory and speed                            |
| `npm run test:memory`            | Land packed and back unchanged, drawn land without a copy, block pictures, a lost graphics card    |
| `npm run test:features`          | New controls, powers, PowerSchool, dimensions, castles, crowds                                     |
| `npm run test:eye`               | Slow motion alone and with two friends, dodging, teacher battles                                   |
| `npm run test:gloomroot`         | Moss, traps, guardians and their tasks, the blast, who may have it                                 |
| `npm run test:break-gloom`       | Who can break Gloomroot, alone and with a friend                                                   |
| `npm run test:servants`          | Creatures and players that turn into servants, alone and with a friend                             |
| `npm run test:moss-orders`       | P in the Gloom Domain, its rooms, alone and with a friend                                          |
| `npm run test:plant-orders`      | P in the plant domain, alone and with a friend, and every order box in your own dimension          |
| `npm run test:domain`            | The Gloom Domain: its size, no way out, golems that hunt, moss that drains                         |
| `npm run test:domain-rule`       | In a domain everybody's abilities work, but Singularity can't teleport                             |
| `npm run test:domain-body`       | Q in every domain, what friends see, the cairn that heals, alone and with a friend                 |
| `npm run test:domain-powers`     | What you can do while you are made of your domain, alone and with a friend                         |
| `npm run test:private-space`     | The private space in a domain, alone and with a friend                                             |
| `npm run test:immune`            | K on a player: immune to one domain, between two players                                           |
| `npm run test:private-dimension` | The portal in a domain, your own dimension, its land and caves, saving, a friend                   |
| `npm run test:natives`           | The creatures of the private dimensions, telling them what to do, bosses, what they drop, a friend |
| `npm run test:gear`              | The powers of the ice, Gloomroot and Thornbloom gear and their G moves, alone and with a friend    |
| `npm run test:snowcrown`         | Snow building, freezing, boosts, healing, Crownfall                                                |
| `npm run test:size`              | Words for sizes, the size buttons, previews and punching to build                                  |
| `npm run test:select`            | "select", two corners, and builds that fill the space                                              |
| `npm run test:describe`          | Describing builds, floors and rooms that can be reached, chests that start empty                   |
| `npm run test:rockets`           | Rocket Fists: rockets, holes, the giant rocket, and with a friend                                  |
| `npm run test:realm`             | The Frost Realm, its castle, who it holds, orders for the ice                                      |
| `npm run test:plants`            | Thornbloom: ivy, growing things, medicine, the plant domain                                        |
| `npm run test:swimming`          | Climbing out of the water onto its edge                                                            |
| `npm run test:chests`            | Shared and private chests, older worlds, a host and two friends, lost messages                     |
| `npm run test:inventory`         | Moving things between the hotbar and the inventory, with old saves                                 |
| `npm run test:mouse`             | Hiding the mouse, also after the browser refused                                                   |
| `npm run test:dropping`          | N: what falls where, picking it up, saving, a host and two friends, lost messages                  |
| `npm run test:steal`             | The ice stealing between players, also with lost messages                                          |
| `npm run test:storm`             | The four storm moves, heat, fear, riding, tornadoes leaving blocks alone                           |
| `npm run test:storm-friends`     | The storm between a host and two friends, with Mimic and energy eye                                |
| `npm run test:singularity`       | Potions, marks, Future Sight, Demons and their class, alone and with friends                       |
| `npm run test:strong`            | Shadow, Energy and Gloomroot against players, traps in the air, shadow hands                       |
| `npm run test:ball`              | The energy ball: what it hits, how hard, how long, slots, the next one                             |
| `npm run test:turns`             | Gloomroot turns everybody into a servant, whatever helps them otherwise                            |
| `npm run test:alchemy`           | Making things out of the ground, fists, mending and gold, alone and with friends                   |
| `npm run test:mimic`             | Every kind of shape, what it can do, who may have it, copies and living suits                      |
| `npm run test:school`            | The big school, every class and teacher, battles, older worlds                                     |
| `npm run test:powers`            | Every move of every power, typed words, raised blocks going away                                   |
| `npm run test:switching`         | Using one power never locks another one, domains included                                          |
| `npm run test:multiplayer`       | A host and a friend in two pages, with ranks, powers and travelling                                |
| `npm run test:touch`             | Playing on an iPad: every button, several fingers, typing, hints, nothing overlaps                 |
| `npm run test:chat`              | Chat between a host and two friends: button, command, who may, flooding                            |
| `npm run test:voice`             | Talking between a host and two friends, muting, listening only, leaving                            |
| `npm run test:server`            | The own address: links, public worlds, ranks, removing, a restart                                  |
| `npm run test:files`             | Worlds as files, and removing a player on the Claude page                                          |
| `npm run test:owners`            | A host and two friends: the headmaster rule and one player per power                               |
| `npm run test:screenshots`       | Pictures to look at                                                                                |
| `npm run test:friends`           | Friends, online and offline, group chats, mail and blocking, on a real copy of the server          |
| `npm run test:full`              | More and bigger worlds than fit in the browser, on a real copy of the server                       |

The tests need Node and Playwright with Chromium. The old comparison test against the first published version was removed, because the game now behaves differently on purpose.

## Where to make a change

| To add                     | Change                                                                                        |
| -------------------------- | --------------------------------------------------------------------------------------------- |
| A block                    | `data/block-library.js` for a material, `data/blocks.js` for a special one                    |
| A weapon, suit or creature | The matching file in `data/`, plus art in `entities/`                                         |
| A power                    | `data/powers.js`, and for a new kind of move `data/move-kinds.js` with `player/move-kinds.js` |
| A dimension                | `data/dimensions.js` and its land in `world/terrain.js`                                       |
| A place in the world       | `world/sites.js` and a builder in `world/landmarks/`                                          |
| A command                  | The matching file in `commands/`, and an example in `ui/help.js`                              |

## Every file

### `src/js/`: Start-up and rules used everywhere

| File         | What it does                                                                            |
| ------------ | --------------------------------------------------------------------------------------- |
| `main.js`    | Wires every module together, starts the game on the menu, and runs one frame at a time. |
| `ranks.js`   | Answers "may this player do that?" and changes ranks.                                   |
| `session.js` | The life cycle of one play session.                                                     |

### `src/js/core/`: Foundations: state, saving, drawing setup

| File             | What it does                                                                                                  |
| ---------------- | ------------------------------------------------------------------------------------------------------------- |
| `audio.js`       | Short synthesised beeps; there are no audio files.                                                            |
| `claude.js`      | Asks Claude for a JSON answer, on the game page only.                                                         |
| `constants.js`   | World size, chunk size, sea level, the save key and the rank ladder.                                          |
| `identity.js`    | A lasting number for this browser's player, so that moss and guardians still know their owner after a reload. |
| `pocket-map.js`  | Where the private dimensions lie, and the numbers of their cells.                                             |
| `renderer.js`    | The one scene everything is added to, the first-person camera, the WebGL renderer and its scale.              |
| `service.js`     | Finds the services the page has: Claude's, or our own server's.                                               |
| `state.js`       | The mutable objects that more than one module reads or changes.                                               |
| `pack.js`        | Makes a world small enough for the online store, in pieces, and reads it back.                                |
| `storage.js`     | Loads everything the game remembers (settings, nickname, the list of worlds) and writes it back.              |
| `utils.js`       | Maths, random, DOM and colour helpers with no game knowledge.                                                 |
| `world-parts.js` | The part of a world that everybody shares, and putting two changed versions of it together.                   |

### `src/js/data/`: Catalogues. Add content here first

| File               | What it does                                                                                                                              |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `block-library.js` | About two thousand extra building blocks, made by combining real-world materials with finishes (raw, polished, bricks, herringbone, ...). |
| `blocks.js`        | Every built-in block, plus the word lists that turn plain English into block effects.                                                     |
| `classes.js`       | The classes at the PowerSchool: teacher, looks, room, advice and attacks.                                                                 |
| `creatures.js`     | Every creature type and the words players may use for it in commands.                                                                     |
| `dimensions.js`    | The other places a world has besides home. Each has a shrine that gives its own power.                                                    |
| `forms.js`         | What Mimic can turn you into, and what each shape can do.                                                                                 |
| `heat.js`          | What is warm, for the lightning serpent that hunts by heat.                                                                               |
| `natives.js`       | Who lives in each kind of private dimension, and the gear they drop.                                                                      |
| `effects.js`       | Every effect of a potion or a curse, good and bad.                                                                                        |
| `potions.js`       | What a few hundred words mean as a potion.                                                                                                |
| `rockets.js`       | The numbers of every rocket of Rocket Fists.                                                                                              |
| `move-kinds.js`    | The numbers for every kind of power move, and the check that keeps unknown moves out.                                                     |
| `powers.js`        | The special abilities a player can own, and everything needed to use and show them.                                                       |
| `recipes.js`       | The shapes of everything the crafting table makes, and what a new creative world starts with.                                             |
| `suits.js`         | Every suit the player can wear.                                                                                                           |
| `terrains.js`      | The kinds of land a world can be made of.                                                                                                 |
| `word-powers.js`   | What about 380 words mean as a power.                                                                                                     |
| `weapons.js`       | Every built-in weapon.                                                                                                                    |

### `src/js/world/`: Blocks, land and sky

| File                 | What it does                                                                                                                                                      |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `chunks.js`          | Turns the voxel array into the triangle meshes that are drawn.                                                                                                    |
| `chunk-mesh.js`      | Makes the meshes of land in as little memory as possible, and gives it back.                                                                                      |
| `custom-blocks.js`   | Adds a player-invented block to the catalogue, and removes them all when another world loads.                                                                     |
| `edits.js`           | Applies a list of block changes, shares them with friends, and keeps an undo history.                                                                             |
| `far-land.js`        | Makes and keeps the land around the middle of a world in pieces, when somebody comes near.                                                                        |
| `frost-realm.js`     | Opens and closes Frost Realms, plant domains and Gloom Domains, grows what stands in their middle, and holds, slows and drains the creatures inside.              |
| `domain-rule.js`     | The rule of every domain: everybody's abilities work inside, but nobody is teleported by Singularity.                                                             |
| `private-space.js`   | The rules of the private space in a domain: who may go in, and what stops at its edge.                                                                            |
| `immunity.js`        | Who is immune to somebody's domain, for one domain.                                                                                                               |
| `pockets.js`         | The private dimensions: which there are, who may be in them, and keeping them apart from the land in a saved world.                                               |
| `pocket-caves.js`    | The caves of the private dimensions: tunnels, halls and the lair at the bottom.                                                                                   |
| `pocket-land.js`     | The land of the private dimensions.                                                                                                                               |
| `portal-ring.js`     | The portals to and from them: the ring of blocks and the opening.                                                                                                 |
| `order-place.js`     | Where somebody's surroundings obey them: their own open domain or their own private dimension.                                                                    |
| `columns.js`         | A number for each column of land, for looking up its piece.                                                                                                       |
| `garden-plan.js`     | What grows in the middle of a plant domain: hedge, giant flowers, vine arches and the pavilion with the heart.                                                    |
| `gloom-plan.js`      | What grows in the middle of a Gloom Domain: claw roots, standing stones and a glowing cairn.                                                                      |
| `graphics.js`        | SetGraphics(0) is the blocky pixel look, setGraphics(1) the smoother "storybook realistic" look.                                                                  |
| `indoors.js`         | Which storeys of the PowerSchool are drawn, and which way a big build goes so that it misses the school.                                                          |
| `loader.js`          | Rebuilds the whole voxel world from a seed, a terrain name, saved edits and invented blocks.                                                                      |
| `moss.js`            | Remembers who grew each piece of Gloomroot moss and what was there before, and grows, breaks, clears, shares and saves it.                                        |
| `sparkstone.js`      | Hides Sparkstone in the rock of Emberdeep, and gives spark ore to whoever breaks one.                                                                             |
| `noise.js`           | Repeatable pseudo-random numbers for a position, used to shape terrain and fill chests.                                                                           |
| `relief-patterns.js` | Describes surfaces such as brick, bark, wool or riveted metal as small height maps.                                                                               |
| `school-version.js`  | Whether a world has the small or the big PowerSchool, and changing it without losing what was built.                                                              |
| `sites.js`           | The fixed places in a big world: the PowerSchool, pink castles, camps and rare islands, plus the shrine in each dimension.                                        |
| `sky.js`             | Everything in the scene that is not blocks or creatures, and how it changes with the time of day.                                                                 |
| `structures.js`      | The starter hut and the trees that terrain generation and the "build a house" command place.                                                                      |
| `craters.js`         | Holes from explosions, and what they leave whole.                                                                                                                 |
| `broken.js`          | What was broken lately, for the mending circle of Alchemy.                                                                                                        |
| `chests.js`          | What is in the chests: what everybody shares, what only one player sees, and who may break a private chest.                                                       |
| `temp-blocks.js`     | Blocks that power moves raise and that go away again.                                                                                                             |
| `tornadoes.js`       | Moves the tornadoes of the storm power and what they carry. They never change a block.                                                                            |
| `tall-land.js`       | Keeps what changed in the sky above the land and in the rock below it, in cubes of 16.                                                                            |
| `terrain.js`         | Fills the voxel array for the current seed and terrain type.                                                                                                      |
| `textures.js`        | Paints block faces, and keeps the ones in use in a texture atlas for the graphics mode in use.                                                                    |
| `tile-patterns.js`   | Flat signs and pictures drawn on top of a block's surface (arrows, faces, doors, chests, ...). Natural surfaces such as brick and bark are in relief-patterns.js. |
| `voxels.js`          | Reads and writes single blocks anywhere in the land, turns cell numbers into positions, and remembers which chunks need re-meshing.                               |

### `src/js/world/landmarks/`: The big buildings and islands

| File                 | What it does                                                                                                                                                                                                             |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `camp.js`            | A big campsite: tents, a main campfire with log seats, cabins, a watchtower, a pond with a dock and canoe, picnic tables, an archery range, a climbing wall, hammocks and supply chests.                                 |
| `big-school.js`      | Builds the big PowerSchool: three classrooms on each of five storeys and in a basement, two more in the front wing, corridors, stairs, the hall, the gym and shared rooms.                                               |
| `big-school-plan.js` | Every size and place in the big PowerSchool, as numbers.                                                                                                                                                                 |
| `castle.js`          | A giant pink castle with peaked towers, a courtyard with blossom trees and a fountain, and a great hall with a throne. Pink cats live here (see entities/population.js).                                                 |
| `island.js`          | Three giant islands with terrain found nowhere else. prism striped cliffs with tall glowing crystal spires, bloom giant flowers and mushrooms over blossom hills, hollow black sand, Gloomroot and hanging stone arches. |
| `school.js`          | The school near spawn: a front desk with the register, four element halls, a gym with the challenge bell, and a portal in the yard.                                                                                      |
| `shapes.js`          | Boxes, hollow rooms, cylinders, cones and trees at positions relative to a site.                                                                                                                                         |
| `shrine.js`          | A stone circle at the arrival point with the shrine in the middle and the portal home.                                                                                                                                   |

### `src/js/entities/`: Creatures and flying things

| File                  | What it does                                                                                                                                                             |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `gear-trap-look.js`   | The ice spikes, roots and thorn cage of the G moves of the dimension armor.                                                                                              |
| `bloom.js`            | The look and sound of Bloomburst.                                                                                                                                        |
| `rootburst.js`        | The look and sound of a Cairnroot that bursts.                                                                                                                           |
| `bumping.js`          | Makes a player who changed shape with Mimic solid to creatures and other players.                                                                                        |
| `dropped-items.js`    | What somebody dropped with N: where it lies, its small model, how it falls.                                                                                              |
| `lying-items.js`      | Weapons and suits that lie in the world: the copies Mimic makes.                                                                                                         |
| `block-model.js`      | One textured block as a model, for the hand and for Mimic.                                                                                                               |
| `core-frost.js`       | Freezing from the inside out: health per second, and the ice that grows out of the middle.                                                                               |
| `creature-ai.js`      | Decides where a creature wants to go, applies the blocks it touches, and moves it.                                                                                       |
| `creature-draw.js`    | Copies a creature's simulated state onto its model each frame and animates it.                                                                                           |
| `creature-models.js`  | Builds the box model for any creature type.                                                                                                                              |
| `creatures.js`        | The list of live creatures (E.mobs) and everything that changes one from the outside.                                                                                    |
| `crowd.js`            | Gives the creatures near the player a full, animated model and draws all others as simple figures, so that a world can hold thousands.                                   |
| `garden-plants.js`    | The giant plants of a plant domain: who they pick, when they bite, and what they look like.                                                                              |
| `vines.js`            | Ivy or healing herbs wound around a body.                                                                                                                                |
| `crown.js`            | The crown and cloak worn by whoever uses Snowcrown.                                                                                                                      |
| `crownfall.js`        | The look of Snowcrown's huge move, a giant crown that drops from the sky.                                                                                                |
| `guardians.js`        | The Cairnroots: raising them, calling them and carrying out their tasks.                                                                                                 |
| `natives.js`          | The creatures of the private dimensions: friendly ones with tasks, hostile ones in the caves, bosses and drops.                                                          |
| `native-models.js`    | The body of each creature of the private dimensions.                                                                                                                     |
| `boss-moves.js`       | How the nine bosses fight, in the host's game and in every friend's.                                                                                                     |
| `moss-golems.js`      | Lets Cairnroots climb out of patches of moss, one every 10 seconds, without a limit.                                                                                     |
| `golem-herd.js`       | Draws all nearby Cairnroots together in a few draw calls.                                                                                                                |
| `gloom-golems.js`     | The golems that rise next to enemies inside a Gloom Domain, and sending them away when it closes.                                                                        |
| `form-model.js`       | Builds and draws the shape of a player changed by Mimic.                                                                                                                 |
| `models.js`           | The shared geometry and materials that creatures, players and the held item are made of, plus floating name labels.                                                      |
| `moss-trap.js`        | Grows a cage of moss around a creature or a player.                                                                                                                      |
| `servants.js`         | Creatures and players that Gloomroot corrupts: when they turn, whom they serve and how they go free.                                                                     |
| `snaplings.js`        | The plant fighters that a plant domain grows by order, and how they find monsters.                                                                                       |
| `shadow-hands.js`     | The dark hands of the shadow power: raising them, and how they go after players.                                                                                         |
| `servant-look.js`     | The moss that grows on whoever is being corrupted.                                                                                                                       |
| `particles.js`        | Confetti bursts (hits, pops, explosions) and short words that float up from creatures.                                                                                   |
| `person-model.js`     | Builds the blocky person shown for other players and for yourself in third person.                                                                                       |
| `physics.js`          | Moves a body through the block world without entering solid blocks, and reports which block effects it is touching.                                                      |
| `population.js`       | Scatters wild creatures around the player, keeps big worlds populated while exploring, moves the pink cats into the castles, and stages the creatures on the start menu. |
| `power-looks.js`      | Draws power moves with flying cubes.                                                                                                                                     |
| `projectiles.js`      | Everything that flies (arrows, staff bolts, pies, creature shots) and the confetti explosion.                                                                            |
| `space-look.js`       | The walls of light of a private space.                                                                                                                                   |
| `portal-look.js`      | The swirl in the portals to private dimensions.                                                                                                                          |
| `realm-look.js`       | The barrier, dome and snowfall of a Frost Realm.                                                                                                                         |
| `gauntlets.js`        | The gauntlets worn by whoever uses Rocket Fists.                                                                                                                         |
| `energy-ball.js`      | The energy ball in the hand, yours and that of friends.                                                                                                                  |
| `flying-balls.js`     | Energy balls that were thrown, and how they burst.                                                                                                                       |
| `rockets.js`          | Flying rockets, their smoke and their explosions.                                                                                                                        |
| `spawn-queue.js`      | Lets a command ask for any number of creatures without freezing the game.                                                                                                |
| `storm-look.js`       | Tornadoes, the lightning serpent, the cloud, lightning, roots and trembling.                                                                                             |
| `singularity-look.js` | Demon horns, the cubes around a player under a potion, and your marked spots.                                                                                            |
| `circles.js`          | The glowing circles of Alchemy, draped over the ground.                                                                                                                  |
| `ground-fists.js`     | Fists and spikes out of the ground.                                                                                                                                      |
| `gold.js`             | Creatures as gold statues, and how gold looks on any body.                                                                                                               |
| `teacher-model.js`    | Builds a teacher and the sign of a classroom.                                                                                                                            |
| `teachers.js`         | The teachers: one in every classroom, with a sign over the door.                                                                                                         |
| `weapon-art.js`       | The picture of every weapon, and the solid model made from that same picture.                                                                                            |

### `src/js/player/`: What the player can do

| File                  | What it does                                                                                                                                                                                                   |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `abilities.js`        | Getting, losing and levelling powers, the PowerSchool's choosing rule, and which one is active.                                                                                                                |
| `block-effects.js`    | Launch pads, bouncy clouds, fans, spinners, slime, freeze plates, healing tiles, hurtful blocks, tickle machines, disco floors, confetti bombs, teleporters and spawner blocks.                                |
| `body.js`             | The size, suit and healing of the body the player has right now, their own or a shape.                                                                                                                         |
| `casting.js`          | Aiming, finding creatures and keeping a power move going.                                                                                                                                                      |
| `challenge-places.js` | Where the dummies, rings and targets of a challenge go, around the school or in a classroom.                                                                                                                   |
| `challenges.js`       | Four timed tests at the school. Passing one raises your power by a level.                                                                                                                                      |
| `claims.js`           | One player per power: who has which power in this world.                                                                                                                                                       |
| `contracts.js`        | Teleport contracts: who has to sign before Singularity sends them somewhere, and the setting for it.                                                                                                           |
| `domain-body.js`      | Turning into your own domain with Q.                                                                                                                                                                           |
| `domain-powers.js`    | What you can do then: walk through its blocks, look like one, sink, slide, freeze, heal.                                                                                                                       |
| `domain-body.js`      | What somebody looks like who turned into their own domain.                                                                                                                                                     |
| `root-trail.js`       | The trail of somebody who moves through the ground, which only they see.                                                                                                                                       |
| `dread.js`            | Who is too scared to move, and whose hits hurt them.                                                                                                                                                           |
| `duel.js`             | A battle with a teacher, from the countdown to the level you win.                                                                                                                                              |
| `duel-attacks.js`     | The seven ways teachers attack.                                                                                                                                                                                |
| `class-travel.js`     | Takes you to a class, from the class board or by command.                                                                                                                                                      |
| `eye.js`              | Warns of danger in slow motion, and points the way to anything you ask it to find.                                                                                                                             |
| `slow-time.js`        | Slow motion within 30 blocks of whoever has the energy eye and is in danger or pressed J, shared between friends.                                                                                              |
| `dropping.js`         | Dropping one of what you hold (N), and picking up what you walk over.                                                                                                                                          |
| `copies.js`           | Making more of yourself with Mimic (M).                                                                                                                                                                        |
| `living-suit.js`      | A player who is a suit or weapon and whoever has it: abilities, control, effects, durability.                                                                                                                  |
| `form.js`             | The Mimic power: copying, typing a shape, changing back, and lending powers.                                                                                                                                   |
| `frost-rush.js`       | The one-minute boosts for freezing somebody.                                                                                                                                                                   |
| `gear-moves.js`       | The G moves of ice, Gloomroot and Thornbloom armor: trap somebody, then spare or kill them.                                                                                                                    |
| `native-gear.js`      | Getting ice, Gloomroot and Thornbloom gear, and what it does to players and creatures.                                                                                                                         |
| `boss-prizes.js`      | The nine weapons that only one boss each drops, and what they do.                                                                                                                                              |
| `gloomroot.js`        | The Gloomroot power: moss on C, guardians on X, Bloomburst on Z.                                                                                                                                               |
| `corruption.js`       | What happens to you in somebody else's moss: being held, turning, watching from a moss body and coming back.                                                                                                   |
| `golem-burst.js`      | Holding X: all golems burst. Also every hit on another player, after a burst or with Sparkstone.                                                                                                               |
| `smite.js`            | Attacks of Shadow, Energy and Gloomroot on players, ten times as strong.                                                                                                                                       |
| `shadow-hands.js`     | The move that calls the hands, and orders for them.                                                                                                                                                            |
| `hand.js`             | The model in the bottom-right corner showing your arm and what you are holding.                                                                                                                                |
| `ice-actions.js`      | What the ice, the moss or the garden of your own domain or dimension does to creatures and players when it is told to.                                                                                         |
| `ice-steal.js`        | What the ice may steal: choosing it, taking it out of somebody's things and handing it over.                                                                                                                   |
| `huge-moves.js`       | What each kind of huge move does.                                                                                                                                                                              |
| `input.js`            | Turns browser events into held-key state, camera turning and calls to game actions.                                                                                                                            |
| `inventory.js`        | Names for items, adding and using up items, and wearing a suit.                                                                                                                                                |
| `move-kinds.js`       | What each ordinary kind of power move does.                                                                                                                                                                    |
| `move-demo.js`        | A teacher showing a move, without hurting anybody.                                                                                                                                                             |
| `movement.js`         | Turns held keys into velocity, applies gravity, flight, swimming, block effects and collisions, then runs the things that happen "while playing": creature bites, slow healing, mining and button auto-repeat. |
| `moves.js`            | Starts one of the four moves of the active power.                                                                                                                                                              |
| `plants.js`           | The Thornbloom power: poison ivy on Z, medicine on C, the plant domain on H, and being on the receiving end of them.                                                                                           |
| `power-sources.js`    | Touching a dimension's shrine.                                                                                                                                                                                 |
| `powers.js`           | The special move of the suit the player is wearing.                                                                                                                                                            |
| `rocket-fists.js`     | The Rocket Fists power: loading, aiming and shooting, and what explosions do.                                                                                                                                  |
| `energy-ball.js`      | Z of Energy: the ball in your hand for two minutes and hitting with it.                                                                                                                                        |
| `selecting.js`        | "select": picking a space with two blocks, and its outline. For builds, and for anything else that needs a space.                                                                                              |
| `snow-building.js`    | Shows a snow design where you look, builds it after a punch and melts it again.                                                                                                                                |
| `private-space.js`    | Choosing and ruling your private space in your own domain, and staying out of somebody else's.                                                                                                                 |
| `immunity.js`         | K on another player: let them in, or make them immune to your next domain.                                                                                                                                     |
| `pockets.js`          | Going through the portal of a domain and back, knocking, and letting in a friend with K.                                                                                                                       |
| `snowcrown.js`        | The Snowcrown power: freezing on X, the Frost Realm on C, Crownfall, healing, and being the victim of them.                                                                                                    |
| `status.js`           | Taking damage, going back to the start, switching mode, and the rules for flight.                                                                                                                              |
| `storm.js`            | The Stormcaller power: tornado, serpent, fear and eye of the storm, and being the victim of them.                                                                                                              |
| `singularity.js`      | The Singularity power: potions, marks and Demons for any player.                                                                                                                                               |
| `alchemy.js`          | The Alchemy power: fists, the mending circle, the golden circle, and real items.                                                                                                                               |
| `alchemy-ground.js`   | Which blocks of the ground a made thing is paid with.                                                                                                                                                          |
| `golden.js`           | Being a gold statue yourself, and getting free.                                                                                                                                                                |
| `effects.js`          | The effects the local player is under, and what they change.                                                                                                                                                   |
| `potion-lookup.js`    | Asks Claude what an unknown potion does.                                                                                                                                                                       |
| `future-sight.js`     | Dodges every hit for a minute and puts you behind the attacker.                                                                                                                                                |
| `demon.js`            | Who is a Demon, their curse, and ending it.                                                                                                                                                                    |
| `teacher-answers.js`  | What a teacher answers, from Claude or from the game's own numbers.                                                                                                                                            |
| `crafting.js`         | Turns lone wood into a crafting table, finds what a filled table makes, and spends the items.                                                                                                                  |
| `mining-size.js`      | How much the Sparkstone pickaxe mines at once, and the frame that shows it.                                                                                                                                    |
| `tools.js`            | Aiming (block and creature ray casts), hitting or breaking (left button, Q) and using, placing or opening (right button, R).                                                                                   |
| `word-lookup.js`      | Turns a typed word into a power, or says that it's not a word.                                                                                                                                                 |

### `src/js/commands/`: Plain-word commands

| File                      | What it does                                                                                                                                                                                     |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `ability-commands.js`     | "give me fire powers", "give sam the power of bubbles", "make me fly forever", "take away sam's powers", "remove everyone's powers", "change my power to water", "set my fire power to level 5". |
| `ai.js`                   | As a last resort a wish is sent to Claude, which answers with game commands to run and/or a list of boxes to build.                                                                              |
| `blueprints-buildings.js` | Castle, house, prank dungeon, ship, pool, bridge, stairs, tower, wall and statue.                                                                                                                |
| `castle-materials.js`     | Finds the block for a color or material, for each part of a build.                                                                                                                               |
| `castle-plan.js`          | Draws castles, houses, igloos, pyramids and towers with floors and rooms.                                                                                                                        |
| `castle-words.js`         | Reads how somebody wants a build: floors, rooms, colors and more.                                                                                                                                |
| `describe.js`             | Puts an order and its description together into something to build.                                                                                                                              |
| `blueprints-shapes.js`    | Rainbow, pyramid, volcano, mountain, floating island, tree, flower, cake, heart, sphere, and the plain cube or platform.                                                                         |
| `builder.js`              | Turns "build a big castle", "make a rainbow" or "put a gold pyramid here" into blocks.                                                                                                           |
| `build-size.js`           | The sizes from small to biggest, the words for them, such as "super giant", and making blocks bigger.                                                                                            |
| `creature-commands.js`    | Spawning ("spawn 5 zombies"), caging ("cage the nearest spider") and telling a group what to do ("have zombies move towards me", "make all the cows dance", "zombies fight skeletons").          |
| `guardian-tasks.js`       | Turns what is typed in the task box into jobs for a guardian.                                                                                                                                    |
| `space-orders.js`         | Typed words for your private space.                                                                                                                                                              |
| `ice-orders.js`           | Understands what is typed to the ice, the moss or the garden, inside your own domain or dimension.                                                                                               |
| `invent.js`               | "make a green block called Zapper that launches me" and "make a weapon called Zing that shoots fire" create a new block or weapon and put it in the player's hand.                               |
| `parse.js`                | The small "understanders" that the command modules share: tidy the text, find a number, a creature type, a group of creatures, a block, an item, or a list of block effects in a sentence.       |
| `player-commands.js`      | Help, graphics, game mode, inventing, wearing, getting items, healing, flying, speed, jump and teleporting yourself.                                                                             |
| `run.js`                  | The single entry point for everything typed into the command bar (or tapped in Help).                                                                                                            |
| `best-try.js`             | A best try at building something the game has no design for: simple drawings, the nearest known thing or a made-up creature.                                                                     |
| `sky-writing.js`          | "build hello words" writes HELLO in blocks, and only "words" at the end does that.                                                                                                               |
| `plant-designs.js`        | Turns typed words into a design out of plants: own designs, or a snow design with other blocks.                                                                                                  |
| `snow-ai.js`              | Asks Claude to design something in snow.                                                                                                                                                         |
| `snow-designs.js`         | Turns typed words into a snow design: own designs, "build" shapes, creature statues, a best try or letters.                                                                                      |
| `world-commands.js`       | Undo, travelling between dimensions, Tickler settings, time of day, weather, gravity, spawning, turning blocks into other blocks, building, caging and ordering creatures.                       |

### `src/js/net/`: Playing with friends

| File                      | What it does                                                                                                |
| ------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `away.js`                 | Playing in a world while its owner is away: who runs it, handing it over, and taking in what friends built. |
| `chat.js`                 | Chat between the players of a world: which commands are messages, sending, showing and the limits.          |
| `chest-messages.js`       | Moves things between players and chests, so that nothing is copied or lost.                                 |
| `cloud.js`                | The line to our own server; looks like Claude's room, db and user services.                                 |
| `friends.js`              | Your friends, groups and mail, and the news about them from our own server.                                 |
| `removing.js`             | The owner sends somebody out for good, and lets them back in.                                               |
| `sharing.js`              | Links, private and public worlds, at our own address.                                                       |
| `connection.js`           | Connects this browser to friends through the page's "room" service.                                         |
| `online.js`               | Reads and writes worlds in the page's online store, and sees to it that one page at a time runs a world.    |
| `invites.js`              | Inviting a waiting player by name, and who may always come back.                                            |
| `link.js`                 | Queueing a message for friends, listing the other players, and describing "who is acting".                  |
| `messages.js`             | Decides what to do with every message that arrives in the shared room.                                      |
| `mimic-messages.js`       | The messages about copies made with Mimic: laying them down and picking them up.                            |
| `moss-messages.js`        | The messages about players who are trapped in moss, turn or go free.                                        |
| `peers.js`                | Keeps NET.others, the list of friends in the room with their body models, up to date.                       |
| `plant-messages.js`       | Healing friends and the giant plants of the domain.                                                         |
| `snow-messages.js`        | The messages of the Snowcrown power, and the checks on them.                                                |
| `steal-messages.js`       | The rules for the ice that steals, and how a thing changes hands safely.                                    |
| `storm-messages.js`       | The messages of the storm power, and the checks on them.                                                    |
| `singularity-messages.js` | The messages of Singularity, and the checks on them.                                                        |
| `shadow-messages.js`      | The messages of the shadow hands and of attacks on players, and the checks on them.                         |
| `gear-messages.js`        | The messages of the G moves of the dimension armor.                                                         |
| `native-messages.js`      | The messages of the creatures of the private dimensions and their gear, and the checks on them.             |
| `alchemy-messages.js`     | The messages of Alchemy, and the checks on them.                                                            |
| `voice.js`                | Talking to the other players: turning it on, the links between browsers, muting and silencing.              |
| `sync.js`                 | Three timers that keep friends in step.                                                                     |

### `server/`: The game's own web address

| File         | What it does                                          |
| ------------ | ----------------------------------------------------- |
| `worker.js`  | Answers page requests and passes live connections on. |
| `hub.js`     | Connections, rooms and online saves.                  |
| `friends.js` | Friends, who is online, group chats and mail.         |
| `rules.js`   | Who may enter, build and change settings.             |

### `src/js/ui/`: Screens and on-screen information

| File                   | What it does                                                                                                                                                                                                                                                                                                                                                              |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `challenge-screen.js`  | The screen in the PowerSchool gym where you pick a challenge.                                                                                                                                                                                                                                                                                                             |
| `chest.js`             | Shows what is in a chest, and lets the player take things out and put what they hold in.                                                                                                                                                                                                                                                                                  |
| `duel-hud.js`          | The two health bars of a battle with a teacher.                                                                                                                                                                                                                                                                                                                           |
| `boss-bar.js`          | The health bar of the boss of a cave.                                                                                                                                                                                                                                                                                                                                     |
| `finder.js`            | A box to type what you are looking for. The eye then shows where it is and how far away.                                                                                                                                                                                                                                                                                  |
| `help.js`              | A list of example commands the player can tap to try, and the controls.                                                                                                                                                                                                                                                                                                   |
| `hud.js`               | The hotbar, the name of the held item, the health bar, the world info in the corner and the red flash when hurt.                                                                                                                                                                                                                                                          |
| `space-box.js`         | The box for your private space: who may come in, or new corners.                                                                                                                                                                                                                                                                                                          |
| `ice-box.js`           | The boxes for telling the ice, the moss or the plants what to do.                                                                                                                                                                                                                                                                                                         |
| `icons.js`             | Draws the small picture for any item key (hotbar, Items screen, chests).                                                                                                                                                                                                                                                                                                  |
| `crafting-screen.js`   | The crafting table: nine spots, what they make, the materials and the list of shapes.                                                                                                                                                                                                                                                                                     |
| `inventory-screen.js`  | E first shows your chest; click it to see your things. In creative and spectator mode that is a catalogue of everything, in tabs with a search box; otherwise the player's bag. The hotbar is at the bottom, and clicks move things between the two. Survival says how to make a crafting table, and players who may build and use commands get the "Invent a block" box. |
| `join-screen.js`       | Join a friend at our own address: the public list, and coming in by link.                                                                                                                                                                                                                                                                                                 |
| `share-screen.js`      | Invite friends at our own address: private or public, links, email, guests.                                                                                                                                                                                                                                                                                               |
| `friends-screen.js`    | The Friends page and the page of one group chat.                                                                                                                                                                                                                                                                                                                          |
| `mail-screen.js`       | The mailbox page.                                                                                                                                                                                                                                                                                                                                                         |
| `mailbox.js`           | The mailbox button with its number, and where the friends and mail pages are shown.                                                                                                                                                                                                                                                                                       |
| `world-file.js`        | Saving a world to a file and opening one.                                                                                                                                                                                                                                                                                                                                 |
| `invite-screen.js`     | The "Invite friends" form of the start menu and the pause screen.                                                                                                                                                                                                                                                                                                         |
| `keep-powers.js`       | A friend who has more than two powers, from before the limit, picks the two they keep.                                                                                                                                                                                                                                                                                    |
| `log.js`               | Say() shows a short line of text to the player.                                                                                                                                                                                                                                                                                                                           |
| `markers.js`           | The pointers for what the energy eye is looking for and for danger it has noticed.                                                                                                                                                                                                                                                                                        |
| `menu.js`              | What is shown before a world is entered: Worlds, New world, Join a friend, Settings, and the Invite friends button. Fetches the online copy before a world with invitations starts.                                                                                                                                                                                       |
| `mine-box.js`          | The box for choosing how much the Sparkstone pickaxe mines at once.                                                                                                                                                                                                                                                                                                       |
| `modal.js`             | The one pop-up panel that every screen (Items, chest, pause, help) is shown in, and the text box for typing commands.                                                                                                                                                                                                                                                     |
| `judge-card.js`        | The card that asks whether you spare or kill whoever you trapped with your armor.                                                                                                                                                                                                                                                                                         |
| `contract-card.js`     | The card in the HUD that asks whether you sign a teleport contract.                                                                                                                                                                                                                                                                                                       |
| `pause.js`             | Game mode buttons, the list of players with their ranks, opening the world to friends, settings, help, and saving and quitting.                                                                                                                                                                                                                                           |
| `portal-screen.js`     | Choose which dimension to travel to.                                                                                                                                                                                                                                                                                                                                      |
| `power-hud.js`         | Shows the active power with its level and four moves, the powers that are always on, the time left on boosts and domains, and the energy eye.                                                                                                                                                                                                                             |
| `touch-controls.js`    | The buttons for playing without a keyboard, made for an iPad: arrows, powers, the ultimate, Hit, Use, Jump and more.                                                                                                                                                                                                                                                      |
| `voice-panel.js`       | Who you talk with, Mute and Stop voice, at the top right while your voice is on.                                                                                                                                                                                                                                                                                          |
| `touch-words.js`       | Says hints with the names of buttons instead of keys on touch screens.                                                                                                                                                                                                                                                                                                    |
| `power-register.js`    | The front desk screen where you choose your powers, or type any power you like.                                                                                                                                                                                                                                                                                           |
| `settings.js`          | Graphics mode, render scale, the world rules, sound and mouse look speed.                                                                                                                                                                                                                                                                                                 |
| `effect-box.js`        | The box for giving effects to whoever has you as a suit or weapon.                                                                                                                                                                                                                                                                                                        |
| `shape-box.js`         | The box for typing what Mimic should turn you into.                                                                                                                                                                                                                                                                                                                       |
| `singularity-boxes.js` | The boxes for a potion, for marked spots and for a Demon.                                                                                                                                                                                                                                                                                                                 |
| `size-picker.js`       | The row of buttons for how big something gets, in the boxes for making things.                                                                                                                                                                                                                                                                                            |
| `snow-box.js`          | The box for typing what to build in snow.                                                                                                                                                                                                                                                                                                                                 |
| `describe-box.js`      | The box that asks how you want a build, after the punch.                                                                                                                                                                                                                                                                                                                  |
| `start-picker.js`      | The first time you enter a big world you pick a pink castle, a giant camp or the PowerSchool as your starting place. You also come back there after being bonked.                                                                                                                                                                                                         |
| `task-box.js`          | The box that opens when you punch your own guardian.                                                                                                                                                                                                                                                                                                                      |
| `native-box.js`        | The box for telling a friendly creature of a private dimension what to do.                                                                                                                                                                                                                                                                                                |
| `teacher-screen.js`    | The screen of a teacher: moves, challenges, a battle and questions. Also the class board.                                                                                                                                                                                                                                                                                 |
