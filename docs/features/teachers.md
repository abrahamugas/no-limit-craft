# Classes and teachers

**What it does.** Every power has its own classroom at the [PowerSchool](powerschool.md), with its own teacher. Right-click a teacher (or press R) to talk.

| Storey   | On the right                 | In the middle                 | On the left                       |
| -------- | ---------------------------- | ----------------------------- | --------------------------------- |
| Ground   | Fire, Miss Cinderby          | Water, Mr Brookwhistle        | Earth, Dame Cobblestow            |
| First    | Wind, Mr Galefinch           | Ice, Miss Rimewick            | Shadow, Professor Duskery         |
| Second   | Energy, Dr Ampersby          | Snowcrown, Lady Hollowfrost   | Gloomroot, Old Mossgrave          |
| Third    | Mimic, Mx Otherby            | Flying, Captain Plumewell     | Super speed, Coach Zipperton      |
| Top      | Super jump, Miss Springett   | Toughness, Sergeant Ironbrook | Typed powers, Professor Quillabee |
| Basement | Thornbloom, Madam Fernhollow | Stormcaller, Mr Thunderley    | Rocket Fists, Dr Fusewright       |

Under the entrance hall, across the corridor from the other three in the basement, is Singularity with Professor Vantwell. Next to it, at the foot of the stairs on the right, is Alchemy with Master Quillon.

A class board on every storey takes you to any class. So does a command: "take me to the fire class".

**What a teacher does.**

- **Moves:** lists the four moves of the power, says what each does, and shows it when you press "Show me". Nobody gets hurt by that.
- **Challenges:** the four [challenges](powerschool.md), here in the classroom. Each one passed gives a level.
- **Questions:** type anything. On the game page Claude answers in the teacher's own voice, using the game's real numbers. Without Claude, for example with `npm run dev`, the teacher answers from the same numbers: moves, waiting times, levels, how to get the power, tips, battles and where things are.
- **Battle:** only when you press "Ask for a battle".

**Battles.**

- They start after a countdown of three seconds and stay in the classroom.
- Both sides have their own battle health, so your real health never changes.
- The teacher has 30 health, plus 14 for each level of your power and 12 for each time you beat them (up to 20 times). They also hit harder and faster.
- Weapons and punches do a quarter of their damage. Moves do all of it.
- **Win:** the power you used the most gains a level. At level 10, and for powers from fruit or a copied player, only the win is counted.
- **Lose:** nothing is lost. The power gets 10 points and you can ask again at once.
- Leaving the room ends it without a winner, and so do four minutes.
- Every attack can be dodged: step out of marked circles, jump over waves, step aside for bolts and dashes.
- Friends can battle the same teacher at the same time. Each sees their own battle, and the others see the teacher at the desk and the effects.

**How it works.** `data/classes.js` has one record per class: teacher, looks, room, advice and three attacks. `entities/teachers.js` puts the teachers in their rooms. They are not creatures: every game makes the same ones, so nothing about them is saved or sent. `ui/teacher-screen.js` is the screen, `player/teacher-answers.js` finds the answers, `player/move-demo.js` shows a move. `player/duel.js` runs a battle, `player/duel-attacks.js` has the attacks and `ui/duel-hud.js` the health bars. During a battle the teacher joins the list that `targets()` in `entities/creatures.js` returns, so moves and shots find them.

**To add a class,** append a record to `CLASSES`. The position decides the room, so never put one in between. The building has 19 rooms and all are used: a twentieth class needs a new school version, see [PowerSchool](powerschool.md). A new power move that looks for creatures must use `targets()` instead of `E.mobs`, or it won't hit teachers.

**Limits.** Visitors and ghosts can't battle. Wins are saved with the world, and for a friend in their own browser.

**Tests.** `npm run test:school`.
