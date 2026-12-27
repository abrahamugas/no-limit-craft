# Controls

| Key                                 | Does                                                              |
| ----------------------------------- | ----------------------------------------------------------------- |
| W A S D or arrows                   | Move                                                              |
| W twice, hold the second            | Sprint                                                            |
| Space                               | Jump, or up while flying                                          |
| Space twice, or F                   | Start or stop flying                                              |
| Shift                               | Down while flying, sprint on the ground                           |
| Left click or Q                     | Hit or break                                                      |
| Right click or R                    | Place, open, wear or eat                                          |
| Right click on one piece of wood    | Turn it into a crafting table. With Shift, build against it       |
| T, or Control twice                 | Type a command                                                    |
| Y                                   | Chat: write to everybody in this world                            |
| K or N                              | Sign or refuse a teleport contract                                |
| Tab                                 | Last command. Tab again goes further back, Shift+Tab goes forward |
| E                                   | Your chest. Click it to see your things                           |
| I                                   | Ask the energy eye, or open Items without the eye                 |
| J, with the energy eye              | Slow down time, until J again. In your own Frost Realm: Shift+J   |
| Z X C, and B                        | Power moves, and next power                                       |
| H                                   | Your power's huge move, from level 10                             |
| C held, with Gloomroot              | Grow moss on what you look at                                     |
| Z, X, C, with Mimic                 | Copy what you look at, type what to be, change back               |
| Right click, after Z with Snowcrown | Build the waiting snow design                                     |
| J, with Snowcrown                   | Tell the ice what to do, inside your own Frost Realm              |
| P, with Gloomroot                   | Tell the moss what to do, inside your own Gloom Domain            |
| Z, X, C, with Rocket Fists          | Load a rocket. Left click or Q shoots it, 1 to 9 lowers the fists |
| Hit your own guardian               | Give it a task                                                    |
| G                                   | Suit power                                                        |
| V, M or Esc, 1 to 9                 | See yourself, menu, pick a slot                                   |

On phones and tablets there are buttons for moving, Jump, Down, Hit, Use and Power. The power panel can be tapped.

**How it works.** `player/input.js` reads keys, mouse and touch. `player/movement.js` turns them into movement. `ui/modal.js` keeps the last 50 commands.
