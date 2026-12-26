# Places

**What it does.** Every new world is 16 times the area of the old ones and has fixed places:

- One pink castle, one giant camp and the PowerSchool near spawn.
- Two more pink castles and two more camps further out.
- Three giant islands: Prism (crystal spires), Bloom (giant flowers and mushrooms) and Hollow (stone arches).

Around all that lies the land of [the big world](big-world.md), with about 100 more castles, 100 camps and 150 islands.

**Pink castles** have peaked towers, a courtyard, a great hall and nine pink cats each. **Camps** have tents, a campfire, cabins, a pond, a watchtower, a climbing wall, and chests with a multitool, pickaxes and other gear.

**Starting place.** Each player picks castle, camp or school the first time they enter a world, and comes back there when they are knocked out.

**Castle switch.** Menu, "Pink castles: on/off". It removes or rebuilds all of them. In a friend's world the host's setting counts, and it can't be changed while friends are connected.

**How it works.** `world/sites.js` lists the places and flattens the ground for them. `world/landmarks/` has one builder for each. `ui/start-picker.js` asks for the starting place. `entities/population.js` adds the cats.

**Limits.** The positions are the same in every new world. Anything built where a castle stands may look odd after switching castles off.
