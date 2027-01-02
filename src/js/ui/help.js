/*
 * The help screen.
 *
 * What: a list of example commands the player can tap to try, and the controls.
 * How: a plain dialog. Tapping an example closes the dialog and runs it through runCommand().
 * Exports: openHelp.
 * Careful: keep the examples working: each one is a real command that the parser must understand, so
 *   they double as a checklist when changing the command modules.
 */
import { el } from '../core/utils.js';
import { runCommand } from '../commands/run.js';
import { showModal, closeModal, backButton } from './modal.js';
import { forTouchHelp, isTouch } from './touch-words.js';

const EXAMPLES = [
  'have zombies move towards me',
  'spawn 200 slimes',
  'make all the zombies dance',
  'cage the nearest spider',
  'zombies fight skeletons',
  'launch every creature',
  'make the dragon giant',
  'let the tickler roam',
  'give me a max suit',
  'make a green block called Zapper that launches me and glows',
  'make a weapon called Thunder spoon that freezes',
  'build a castle',
  'build a red castle with 4 floors and a chest room',
  'build a trap dungeon',
  'turn the ground into gold',
  'make it night',
  'low gravity',
  'teleport me home',
  'make me operator',
  'make me headmaster',
  'give me fire powers',
  'give me dragon powers',
  'give me gloomroot powers',
  'clear my moss',
  'golems, get me 100 gold',
  'golems come back',
  'stop growing golems',
  'send my golems away',
  'hands, attack the zombies',
  'let my servants go',
  'give me mimic powers',
  'turn me into a dragon',
  'change back',
  'give me snowcrown powers',
  'melt my snow',
  'give me storm powers',
  'give me plant powers',
  'clear my plants',
  'give me rocket fists powers',
  'give me singularity',
  'end all demons',
  'contracts always on',
  'contracts always off',
  'contracts ask me',
  'give me alchemy',
  'clear my alchemy',
  'select',
  'free everyone',
  'take away my powers',
  'take me to the fire class',
  'travel to Skyreach',
  'realistic graphics',
  'undo',
];

const KEYS =
  'WASD or arrow keys: move    Double-tap W and hold: sprint    Mouse: look    Space: jump\n' +
  'Q inside your own domain: turn into what it is made of, and back. You walk through its blocks, and look like one when you stand still\n' +
  'Made of Gloomroot: hold Shift to sink into the ground and move there, press Shift again to come out. Hitting mines the block you are in, the way you look\n' +
  'Left click or Q: hit or break    Right click or R: place, open, wear or eat\n' +
  'Double-tap Space or F: fly    Space: up    Shift: down while flying\n' +
  'Y or the Chat button, or / and then "send hello": write to everybody in this world\n' +
  'Voice, next to the chat box: talk to everybody here who turned it on too    U: mute yourself\n' +
  '/ or Enter, or Control twice: command    Tab: your last command, again for older ones\n' +
  'E: your chest    I: ask the energy eye    J: slow down time with the energy eye, until you press it again (Shift + J in your own Frost Realm)    Z, X, C: power moves    H: huge move at level 10    B: next power    G: suit power\n' +
  'With the energy eye: press I and type "gloomroot portal", "ice portal" or "plant portal" to find the portal of that dimension from far away\n' +
  'N: drop one of what you hold. Whoever walks over it picks it up\n' +
  'V: see yourself    1 to 9: pick a slot    Esc: menu\n' +
  'Crafting: put down one piece of wood and right click it for a crafting table. Shift and right click puts a block against the wood instead\n' +
  'In your own dimension: right click a friendly creature, also with a block in your hand, to tell it what to do. Those in the caves attack you and drop gear\n' +
  'A friend who right-clicked the portal of your domain: look at them and press K to let them into your own dimension. K on any other player makes them immune to your next domain, and K again takes it back\n' +
  'Ice, Gloomroot or Thornbloom armor: G traps whoever you look at. Then K kills and 0 spares\n' +
  'Sparkstone pickaxe: right click with it, or say "mine 4 x 4", to choose how much it mines at once, up to 10 x 10\n';

/** The same for touch screens (ui/touch-controls.js). */
const TOUCH =
  'Arrows: move. Slide your thumb between them    Tap up twice and hold it, or hold Run: sprint    Drag anywhere: look\n' +
  'Hit: hit or break. Drag while you hold it to aim    Use: place, open, wear or eat    Jump, or Up while flying\n' +
  'Fly: start or stop flying    Down: while flying    View: see yourself\n' +
  'Drop: drop one of what you hold. Whoever walks over it picks it up\n' +
  'The three buttons above Use, Hit and Jump: power moves    The round one on top: your ultimate, from level 10\n' +
  'Chat, then Voice: talk to everybody here who turned it on too\n' +
  'With the energy eye: tap Find and type "gloomroot portal", "ice portal" or "plant portal" to find the portal of that dimension from far away\n' +
  'Tap the name of your power at the top left for the next one\n' +
  'Crafting: put down one piece of wood and tap Use on it for a crafting table. Hold Run and tap Use to put a block against the wood instead\n' +
  'In your own dimension: tap Use on a friendly creature, also with a block in your hand, to tell it what to do. Those in the caves attack you and drop gear\n' +
  'A friend who tapped Use on the portal of your domain: look at them and tap Let in at the top left to let them into your own dimension. Immune on or off, there too while you look at any other player, makes your next domain leave them alone\n' +
  'Ice, Gloomroot or Thornbloom armor: Suit power traps whoever you look at. Then tap Spare or Kill\n' +
  'Sparkstone pickaxe: tap Use with it, or say "mine 4 x 4", to choose how much it mines at once, up to 10 x 10\n';

const POWERS =
  'Energy: Z puts an energy ball in your hand for 2 minutes. Get close and hit somebody with it, as often as you like. Right click throws it, and then it is used up. In another slot you have your usual things\n' +
  'Shadow: Z calls three dark hands out of the ground that go after players first, then creatures. Punch one or say "hands, dance" to tell them what to do\n' +
  'Gloomroot: hold C to grow moss or to trap anybody you can see, also in the air, X raises two more guardians (up to 100), holding X bursts them all to hurt players and makes your hits on players stronger, 5 by 5 moss makes one every 10 seconds, punch one or say \"golems, dance\" to give them all a task. H at level 10 opens the Gloom Domain, 624 blocks wide: nobody gets out, the moss drains them and golems hunt them, until you press H again. Inside it P tells the moss what to do, and the cairn heals you until others break ten of its stones. Whoever is in your moss for 10 seconds, a creature or a player, turns into your servant, and nobody but the headmaster can resist: say "let sam go" to free them\n' +
  'Private space: inside your own domain (Frost Realm, plant domain or Gloom Domain) O at one corner and O again at the opposite one makes a private space that nothing gets into except you, until you let them\n' +
  'Mimic: Z copies what you look at, X lets you type what to be, C changes you back. As a block, weapon or suit press M to make more of yourself, or hold it while you walk. As a suit right-click a friend to get onto them. Whoever right-clicks you puts you on, and you control them until they are knocked out or other players have hit you 200 times. Then they have 10 seconds to press L. While you control somebody, press T to give them control and stay on them, and T again to take it back. As a weapon you go into their things. Press O to give them effects, L to let go\n' +
  'Snowcrown: Z lets you type what to build and choose how big. You see it first, then punch to build it. X freezes from the inside, C opens your Frost Realm, J tells its ice what to do\n' +
  'Stormcaller: Z throws a tornado, X calls the lightning serpent (W flies where you look, left click strikes), C scares everybody stiff, H makes you a storm cloud (left click lightning, right click tornado)\n' +
  'Thornbloom: Z winds poison ivy around whoever you look at, X lets you type what to grow and choose how big, then punch to build it, C heals your friends and you, H at level 10 opens a garden whose plants fight for you. Inside it P tells the plants what to do\n' +
  'Rocket Fists: Z, X and C load a rocket, left click or Q shoots it, 1 to 9 puts your fists down\n' +
  'Singularity: Z brews any potion, for you or for somebody within 30 blocks, whom you then touch or punch, X marks a spot or sends somebody to one if they sign the contract, C makes every hit miss for a minute and puts you behind them, H at level 10 makes anybody a Demon\n' +
  'Teleport contracts: K signs, 0 refuses. In Settings you can choose always on, always off, or on or off for the next one\n' +
  'Alchemy: Z lets you type what to make out of the ground and choose how big. You see it first, then punch to build it. X brings fists out of the ground, C heals and mends what was broken, H at level 10 turns everybody around you to gold until another player hits them three times\n' +
  'PowerSchool: right-click a teacher to see moves, take a challenge, ask something or battle';

export function openHelp() {
  const exampleButtons = EXAMPLES.map((example) =>
    el('button', {
      textContent: example,
      onclick() {
        closeModal();
        runCommand(example);
      },
    }),
  );
  showModal(
    el('div', { className: 'row' }, el('h2', { textContent: 'Things you can say' }), backButton()),
    el('p', {
      style: 'margin:0',
      textContent: 'Press / or Enter, then type in your own words. Tap one to try it.',
    }),
    el('div', { className: 'row' }, ...exampleButtons),
    el('h3', { textContent: 'Controls' }),
    el('p', {
      style: 'margin:0;white-space:pre-line',
      textContent: (isTouch() ? TOUCH : KEYS) + forTouchHelp(POWERS),
    }),
  );
}
