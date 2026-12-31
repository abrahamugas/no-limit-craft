# Turning into your domain

Press Q inside your own open domain and you turn into what it is made of. Q again turns you back. On an iPad it is a button below the name of the power.

| Domain       | You are made of                                             |
| ------------ | ----------------------------------------------------------- |
| Frost Realm  | Snow and ice in a swirl. The crown stays, the cloak doesn't |
| Plant Domain | Leaves and petals in a swirl                                |
| Gloom Domain | Dark Gloomroot, and Gloomroot that glows, in a swirl        |

- Small pieces of both whirl around you. Friends see it too.
- You fight and use your powers as always, and get the powers below. You see yourself from behind; V changes that.
- It ends when you leave the domain, when the domain closes, or when something else changes your shape. In a shape of Mimic, change back first.
- Everywhere else Q still hits. In your own domain only left click does.
- Nobody can do it in somebody else's domain. It also works in your own private dimension.

## What you can do in it

| Made of   | Walk through       | Also                                                                                                                            |
| --------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| Gloomroot | Gloomroot          | Half damage while you touch Gloomroot. Hold Shift to sink into the ground, press Shift again to come out                        |
| Ice       | Ice and snow       | You slide more than twice as fast as you run. Whoever hits you is frozen for a second, creatures and players                    |
| Plants    | Leaves and flowers | Grass and leaves heal 1 health every two seconds. Hold Shift next to a flower, look at another one and let go to come out there |

- **Tunnels:** C turns only the outside of things into moss. Walk into that moss and hold C, and the next blocks turn as well, the way you look. Look steeply down to dig down, and up while you jump to come up again. For everybody else the tunnel is solid.
- **In the ground** you move three times as fast as you run, with the walking keys, and see everything above. A trail of glowing Gloomroot shows where you are, and only you see it. You go below walls and up and down hills. Nobody sees or hurts you, and you can't fight, but you can mine. There is no time limit. You can't leave your domain that way.
- **Mining inside of blocks** works in all three domains, in a wall, a tunnel and in the ground. You break the block that you are in first, and then the next one the way you look: down, sideways or up, never one further away. You get it as always, and the Sparkstone pickaxe takes its whole size that way. It doesn't turn you back or push you out. In the ground, look down to go deeper as you mine. From inside of a wall you still hit a creature in front of you without breaking the wall.
- **Stand still for 2 seconds** and you look like a block: Gloomroot, ice or a bush. Your name is gone and creatures don't notice you. Hitting doesn't end it, only moving does.
- What you walk through still carries you, so a floor of it is safe. Turning back inside a block puts you in the nearest open spot.
- On an iPad the Run button says Sink, and then Come out.

Guesses, easy to change: the numbers, being safe in the ground, no time limit there, and 6 seconds at most inside a flower. They are at the top of `player/domain-powers.js`.

**How it works.** `player/domain-body.js` has the rules and keeps the kind of domain in `P.domainBody`. `entities/domain-body.js` paints the look from the two blocks in `LOOKS`; a new kind of domain needs a line there and `made` in `REALM_KINDS` (`world/frost-realm.js`). Friends learn it from presence field `c`. The powers are in `player/domain-powers.js`, and the trail is `entities/root-trail.js`. To friends, a disguise is a shape like those of Mimic (field `f`), and somebody in the ground is a spectator.

**Tested** with `npm run test:domain-body` and `npm run test:domain-powers`.
