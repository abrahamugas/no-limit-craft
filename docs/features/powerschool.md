# PowerSchool

**What it does.** One school stands near spawn in every new world. Right-click the register on the front desk to choose a power, or type any word. Everybody can have [two powers](powers.md#two-powers-each-for-good), the headmaster any number. If it isn't a real word, the game says so and you choose again ([Powers](powers.md)).

- **Energy** starts at full power and brings shadow and the energy eye. A headmaster also gets Gloomroot.
- **Every other power** starts at level 1 and grows with use.
- **Gloomroot** is on the register only for a headmaster.
- **Taken powers** are grey, with the name of who has them. See [One player per power](powers.md#one-player-per-power).
- **It is for good.** The register asks once more before a choice counts. Only the headmaster can switch powers later, by command. With two powers it shows what you have and offers no more.

**The building.** Five storeys and a basement with three big classrooms on each, and a wing in front with the entrance hall, the front desk, the gym, shared rooms and two staircases. Two more classes are in the front wing of the basement: [Singularity](singularity.md) under the entrance hall and [Alchemy](alchemy.md) at the foot of the stairs. So every power has its own. [Every class has its own teacher](teachers.md).

It has about 64 times the floor space of the first school. Both were measured the same way: count every block of floor indoors that has two free blocks above it. That gives 797 for the first school and 50,947 for this one, of which about 8,500 are in the basement.

**Older worlds.** The first time a world with the small school opens, it gets the big one. If somebody built where the big school would stand, the small one stays. The headmaster can then say "make the powerschool bigger": everything that was placed stays where it is, also inside the new walls, and holes that were dug are put aside. "Make the powerschool smaller" brings it all back. Both need friends to be disconnected.

The basement came later, and after that the class under the entrance hall, where a hall and a trophy room were, and the one beside it, where the boiler room was. A world with the big school gets them by itself, unless somebody dug or built under the school. Then nothing changes until the headmaster says "make the powerschool bigger".

**Challenges.** Right-click the bell in the gym, or ask a teacher. Each one passed raises the active power by one level.

| Challenge       | Goal                                      | Time       |
| --------------- | ----------------------------------------- | ---------- |
| Dummy smash     | 14 hits on straw dummies                  | 35 seconds |
| Beacon dash     | 7 glowing rings                           | 50 seconds |
| Target practice | 8 floating targets                        | 45 seconds |
| Power drill     | 6 moves on Z, X and C, each up to 3 times | 60 seconds |

In Target practice every move also throws a spark that can hit a target.

**How it works.** A world has a school version: 1 is the small school (`world/landmarks/school.js`), 2 the big one (`world/landmarks/big-school.js`, with every size in `big-school-plan.js`), 3 the same with a basement, 4 with the class under the entrance hall. `world/school-version.js` decides which one an older world gets. Only the storeys near you are drawn (`world/indoors.js`), so the big building stays fast. `ui/power-register.js` is the desk, `chooseSchoolPower()` in `player/abilities.js` holds the rules, and `player/challenges.js` runs the tests. The original request and answers are kept in the project's shared files.

**Limits.** Small worlds from before the PowerSchool have none. Changing a number in `big-school-plan.js` changes everybody's school, so make a new version instead. Several players can run challenges at once, but each sees only their own rings and targets.
