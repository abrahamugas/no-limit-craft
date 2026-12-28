# Voice

**What it does.** Press Chat (or Y), then Voice next to the box. The browser asks for the microphone once. From then on you hear everybody in this world who turned voice on too, and they hear you, at the same loudness wherever they are.

A small panel at the top right shows who you talk with. A name lights up while that player speaks.

- **Mute** or the key U: they no longer hear you. The others see "(muted)".
- **Press a name:** you no longer hear that player. Only you notice. Press again to undo it.
- **Stop voice,** in the panel or in the chat box: the microphone goes off. Leaving the world does the same.

**Without a microphone** you can still listen. The Voice button is only there if the device has a microphone or a speaker.

**Who may.** Everybody who was invited, visitors and servants of the moss too. When the first player turns voice on, the others get a line that tells them how to join. Nobody is heard before they press Voice themselves.

**Not in public worlds.** Voice is off while a world is on the public list, for everybody in it, and stops when the creator makes a world public. Nobody can check what strangers say, and see "internet address" below. The server decides this (`mayTalk()` in `server/hub.js`).

**How it works.** `net/voice.js` connects each two players directly with WebRTC, so no sound goes through our server and it costs nothing. The room only carries what sets a connection up, and the presence says who has voice on. `ui/voice-panel.js` is the panel. A connection that breaks is tried again by itself.

**Guesses the owner has not confirmed.** Off in public worlds, the microphone stays open instead of holding a key to talk, everybody is equally loud, and the key is U.

**Limits.**

- 8 players can talk at once, because everybody sends their voice to everybody.
- Two players on very strict networks, such as some schools and companies, may not connect. The panel then says "(can't connect)". A relay (TURN) would fix that. Cloudflare has one, but it needs a key from the owner's account.
- Players who talk are connected directly, so their computers learn each other's internet address. To find its own address, a browser asks a server of Cloudflare or Google; no sound goes there.
- Nothing is recorded or filtered. The creator can [remove a player](links-and-public-worlds.md).
- On the Claude page the browser may refuse the microphone. Then you only listen.

**Tests.** `npm run test:voice`: three players whose pretended microphones beep, over real connections on one computer. `npm run test:server` checks the rule for public worlds.
