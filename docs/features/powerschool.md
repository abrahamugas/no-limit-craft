# PowerSchool

**What it does.** One school stands near spawn in every new world. Right-click the register on the front desk to choose **one** power, or type any word. If it isn't a real word, the game says so and you choose again ([Powers](powers.md)).

- **Energy** starts at full power and brings shadow and the energy eye. A headmaster also gets Gloomroot.
- **Every other power** starts at level 1 and grows with use.
- **Gloomroot** is on the register only for a headmaster.
- **Taken powers** are grey, with the name of who has them. See [One player per power](powers.md#one-player-per-power).
- **Changing it** is allowed during the first 48 hours of play after the first choice. Time only counts while playing. The new power starts at its own first level. After that only a headmaster can change it.

**Challenges.** Right-click the bell in the gym. Each one passed raises the active power by one level.

| Challenge       | Goal                              | Time       |
| --------------- | --------------------------------- | ---------- |
| Dummy smash     | 14 hits on straw dummies          | 35 seconds |
| Beacon dash     | 7 glowing rings around the school | 50 seconds |
| Target practice | 8 floating targets                | 45 seconds |

In Target practice every move also throws a spark that can hit a target.

**How it works.** `world/landmarks/school.js` builds it, `ui/power-register.js` is the desk, `chooseSchoolPower()` in `player/abilities.js` holds the rules, and `player/challenges.js` runs the tests. The original request and answers are kept in the project's shared files.

**Limits.** Worlds saved before 25 December 2026 have no school. Several players can run challenges at once, but each sees only their own rings and targets.
