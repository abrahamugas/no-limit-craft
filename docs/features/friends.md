# Friends, group chats and mail

Only at [the game's own address](../HOSTING.md), for players with [an account](accounts.md). The Claude page and friends who came by link without an account don't have it.

**Add friend** is on the start page, next to Invite friends and Join a friend. Type the user name of a player. They get a request in their mailbox, and you are friends once they accept. If they had asked you already, you are friends at once.

**Online or offline.** A green dot is online, a gray dot is offline, and it says so in words too. Online means that the game is open, also on the start page. Only friends see it. When a connection breaks, it takes about 8 seconds to turn gray.

**Group chats.** New group chat on the Friends page: give it a name and tick friends. Whoever made the group adds friends of theirs and takes players out. Everybody can leave. When the maker leaves, the group belongs to whoever is in it longest. New members don't see what was written before. This is not the [chat of a world](chat.md), which everybody in that world reads.

**The mailbox** is in the top right corner, with the number of new mails and requests. Choose a friend, write or pick a ready sentence such as "Hey, wanna play?", and press Send mail. Mail waits for somebody who is offline, and stays until it is deleted.

**The Join button.** Under Take them to your world the sender picks a world, and the mail gets a button that takes the friend there. On the start page that can be any world on this computer, while playing only the one being played. The friend may come in from then on and build while the owner plays; the owner changes that or removes them under [Invite friends](links-and-public-worlds.md). Pressing it while playing saves and leaves that world first. If the owner isn't playing, the friend can look around.

**While playing** mail, requests and group messages show in the corner. The mailbox is next to Menu, and Friends and mail is in the menu (M or Esc), for when the game has caught the mouse. Its number counts unread group messages too.

**Remove and Block** are behind "..." beside a friend. Both take the two of you out of groups that the other one made. Somebody you blocked can't send mail or requests, and isn't told. In groups of others you don't see each other's messages. Unblock is at the bottom of the Friends page.

**How it works.** `server/friends.js` keeps everything and is the lock: the browser only shows it. `net/friends.js` holds what the server sent, `ui/friends-screen.js` and `ui/mail-screen.js` are the pages, and `ui/mailbox.js` shows them on the start menu and in the game.

**Owner's answers.** Type their name, they say yes. Group chat works on the start page and in the game. Mail has words and can have a Join button.

**Guesses the owner has not confirmed.** Only friends can send mail, more than one group, who may add players to one, and that a friend who comes by Join button can build while the owner plays.

**Limits.**

- 100 friends and requests, 20 groups for each player, 20 players in a group.
- 200 letters for a message and 500 for a mail. A group keeps its last 100 messages.
- 100 mails in a mailbox. Then the oldest one that was read goes. If none was read, the sender is told that it is full.
- In ten minutes: 40 requests, 40 mails, 300 group messages.
- Nothing is filtered for bad words.
- A world that is only on another computer of yours can't get a Join button until you have played it on this one.
- Ending a friendship doesn't take back who may come into a world.

**Tests.** `npm run test:friends`: three friends and a stranger on a real copy of the server.
