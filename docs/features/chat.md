# Chat

**What it does.** Press Chat at the top of the screen, or Y. The box opens with "Send " in it: write your message behind it and press Enter or Send. Everybody in the world sees it in the corner, with your name in front.

It also works as a command: press / or Enter and type "send hello". The button next to the box then says Send instead of Do it.

The button Voice next to the box lets you [talk](voice.md) instead.

**Who may.** Everybody, visitors and servants of the moss too. No permission for commands is needed.

**Commands that begin with "send"** stay commands when typed as a command: "send me home", "send me to 10 70 20", "send me to the castle", "send my golems away". After the Chat button everything is a message.

**How it works.** `net/chat.js` tells messages from commands, sends them and shows what comes in. `ui/log.js` shows them: chat stays for 20 seconds, other lines for 7. A message goes straight to every player, without the host in between.

**Guesses the owner has not confirmed.** Everybody in the world gets each message, visitors may write, and the key is Y.

**Limits.**

- 200 letters per message, and 6 messages in 10 seconds. A player whose game sends more than 8 in 10 seconds is not shown until they slow down.
- Messages are not kept: somebody who joins later doesn't see them, and there is no list to read back.
- Nothing is filtered, also not in public worlds. The creator can [remove a player](links-and-public-worlds.md).
- No private messages to one player here. Friends can send each other [mail](friends.md) and have group chats.
