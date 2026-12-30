# Turning into your domain

Press Q inside your own open domain and you turn into what it is made of. Q again turns you back. On an iPad it is a button below the name of the power.

| Domain       | You are made of                                             |
| ------------ | ----------------------------------------------------------- |
| Frost Realm  | Snow and ice in a swirl. The crown stays, the cloak doesn't |
| Plant Domain | Leaves and petals in a swirl                                |
| Gloom Domain | Dark Gloomroot, and Gloomroot that glows, in a swirl        |

- Small pieces of both whirl around you. Friends see it too.
- It is only a look: you walk, fight and use your powers as always. You see yourself from behind; V changes that.
- It ends when you leave the domain, when the domain closes, or when something else changes your shape. In a shape of Mimic, change back first.
- Everywhere else Q still hits. In your own domain only left click does.
- Nobody can do it in somebody else's domain.

**How it works.** `player/domain-body.js` has the rules and keeps the kind of domain in `P.domainBody`. `entities/domain-body.js` paints the look from the two blocks in `LOOKS`; a new kind of domain needs a line there and `made` in `REALM_KINDS` (`world/frost-realm.js`). Friends learn it from presence field `c`.

**Tested** with `npm run test:domain-body`.
