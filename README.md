# 🌊 @synacwave/baileys

[![Logo](https://i.ibb.co/gbjjJDmL/photo-2026-10-05-10-49-04-7693134064701669408.jpg)](https://www.npmjs.com/package/@synacwave/baileys)

<p align="center">
   Baileys fork with sound stickers, shared chat themes, group status (incl. close friends), location button cards, high-quality link previews, sticker reactions, view-once text, and production bot helpers.
   <br><br>
   <a href="https://www.npmjs.com/package/@synacwave/baileys">
      <img src="https://img.shields.io/npm/v/@synacwave/baileys?style=for-the-badge&logo=npm"/>
   </a>
   <a href="https://www.npmjs.com/package/@synacwave/baileys">
      <img src="https://img.shields.io/npm/dm/@synacwave/baileys?style=for-the-badge&logo=npm"/>
   </a>
   <a href="https://github.com/Synacwave/baileys">
      <img src="https://img.shields.io/github/stars/Synacwave/baileys?style=for-the-badge&logo=github"/>
   </a>
   <a href="LICENSE">
      <img src="https://img.shields.io/badge/license-MIT-blue?style=for-the-badge"/>
   </a>
   <a href="https://nodejs.org">
      <img src="https://img.shields.io/badge/node-%3E%3D20-339933?logo=node.js&labelColor=green&logoColor=white&style=for-the-badge"/>
   </a>
   <a href="#">
      <img src="https://img.shields.io/badge/ESM-only?logo=javascript&labelColor=yellow&logoColor=black&style=for-the-badge"/>
   </a>
</p>

<p align="center">
   <a href="https://github.com/Synacwave/baileys">GitHub</a> ·
   <a href="https://www.npmjs.com/package/@synacwave/baileys">npm</a> ·
   <a href="https://github.com/Synacwave/baileys/releases">Releases</a>
</p>

> [!IMPORTANT]
> This is a fork based on [@itsliaaa/baileys](https://github.com/itsliaaa/baileys) and [WhiskeySockets/Baileys](https://github.com/WhiskeySockets/Baileys).
> Full credit belongs to the original maintainers. Attribution must be preserved.

### 📋 Table of Contents

- [✨ Highlights](#-highlights)
- [📥 Installation](#-installation)
- [🌐 Connect](#-connect)
- [🔐 Auth state](#-auth-state)
- [🗄️ Store](#%EF%B8%8F-store)
- [✉️ Core messages](#%EF%B8%8F-core-messages)
- [📁 Media](#-media)
- [👉🏻 Interactive](#-interactive)
- [🔗 Link preview](#-link-preview)
- [📍 Location button card](#-location-button-card)
- [🧑‍✈️ Group status & stories](#%EF%B8%8F-group-status--stories)
- [😁 Sticker reaction](#-sticker-reaction)
- [👁️ View-once text](#%EF%B8%8F-view-once-text)
- [🔊 Sound & premium stickers](#-sound--premium-stickers)
- [🎨 Chat themes](#-chat-themes)
- [✨ Rich / unified responses](#-rich--unified-responses)
- [📣 Newsletter](#-newsletter)
- [👥 Groups & communities](#-groups--communities)
- [👤 Profile & privacy](#-profile--privacy)
- [🧰 Bot helpers](#-bot-helpers)
- [📡 Events](#-events)
- [📦 Fork base](#-fork-base)
- [📣 Credits](#-credits)

### ✨ Highlights

- 🚫 No obfuscation
- 🧩 Sound stickers, chat themes, group status (incl. close friends), sticker reactions
- 📍 Location button cards (`buttonsMessage` + `locationMessage`, headerType 6)
- 🔗 `linkPreview: true | false | object` + `sendHighQualityPreview`
- 👁️ Dedicated view-once text helpers
- 🤖 Bot helpers (Meta AI, reply, favorites, context)
- 📦 ESM-only, Node.js ≥ 20
- 🧩 Compatible with upstream Baileys / itsliaaa message shapes

### 📥 Installation

```bash
npm install @synacwave/baileys
```

```json
"dependencies": {
  "@synacwave/baileys": "latest"
}
```

Optional peers:

| Package | Use |
| --- | --- |
| `sharp` / `jimp` / `@napi-rs/image` | Thumbnails & image processing |
| `link-preview-js` **>= 3** (v3 / v5 / v6) | Auto & high-quality link previews |
| `audio-decode` | Audio waveform / decode helpers |
| `better-sqlite3` | `useSqliteAuthState` on older Node |

System: `ffmpeg` / `ffprobe` for media processing.

#### Import

```js
import makeWASocket, {
  useMultiFileAuthState,
  DisconnectReason,
  delay
} from '@synacwave/baileys'
```

### 🌐 Connect

```js
import makeWASocket, {
  useMultiFileAuthState,
  DisconnectReason,
  delay
} from '@synacwave/baileys'

const connect = async () => {
  const { state, saveCreds } = await useMultiFileAuthState('session')
  const sock = makeWASocket({
    auth: state,
    printQRInTerminal: true
  })

  sock.ev.on('creds.update', saveCreds)

  sock.ev.on('connection.update', async (update) => {
    const { connection, lastDisconnect, qr } = update
    if (qr && !sock.authState.creds.registered) {
      await delay(1500)
      const code = await sock.requestPairingCode('234xxxxxxxxxx')
      console.log('Pairing code:', code)
    } else if (connection === 'close') {
      const shouldReconnect =
        lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut
      if (shouldReconnect) connect()
    } else if (connection === 'open') {
      console.log('Connected')
    }
  })

  sock.ev.on('messages.upsert', async ({ messages }) => {
    for (const msg of messages) {
      if (!msg.message || msg.key.fromMe) continue
      await sock.sendMessage(msg.key.remoteJid, { text: 'Hello from Synacwave' })
    }
  })
}

connect()
```

### 🔐 Auth state

```js
import {
  useMultiFileAuthState,
  useSingleFileAuthState,
  useSqliteAuthState
} from '@synacwave/baileys'
```

| Helper | Description |
| --- | --- |
| `useMultiFileAuthState(folder)` | Classic multi-file JSON session |
| `useSingleFileAuthState(file)` | Single JSON file |
| `useSqliteAuthState(path)` | SQLite session (`better-sqlite3` on older Node) |

### 🗄️ Store

```js
import { makeInMemoryStore } from '@synacwave/baileys'

const store = makeInMemoryStore({ socket: sock })
store.bind(sock.ev)
// store.chats, store.contacts, store.messages
```

> Prefer your own store in production — full history in RAM grows quickly.

---

### ✉️ Core messages

#### Text / mention / react / pin / keep / forward

```js
await sock.sendMessage(jid, { text: 'Hello' })

await sock.sendMessage(jid, {
  text: 'Hi @user',
  mentions: ['123@s.whatsapp.net']
})

await sock.sendMessage(jid, {
  text: 'Everyone',
  mentionAll: true
})

await sock.sendMessage(jid, {
  react: { text: '👍', key: message.key }
})

await sock.sendMessage(jid, {
  pin: message.key,
  type: 1,
  time: 86400
})

await sock.sendMessage(jid, {
  keep: message.key,
  type: 1
})

await sock.sendMessage(jid, {
  forward: message
})
```

#### Contact / location / event / poll / product / group invite

```js
await sock.sendMessage(jid, {
  contacts: {
    displayName: 'Name',
    contacts: [{ vcard: 'BEGIN:VCARD\nVERSION:3.0\nFN:Name\nTEL:+123\nEND:VCARD' }]
  }
})

await sock.sendMessage(jid, {
  location: {
    degreesLatitude: 0,
    degreesLongitude: 0,
    name: 'Place',
    address: 'Address'
  }
})

await sock.sendMessage(jid, {
  event: {
    name: 'Meetup',
    description: 'Description',
    startDate: new Date(Date.now() + 3600000),
    endDate: new Date(Date.now() + 7200000)
  }
})

await sock.sendMessage(jid, {
  poll: { name: 'Vote', values: ['Yes', 'No'], selectableCount: 1 }
})

await sock.sendMessage(jid, {
  product: {
    productImage: { url: 'https://example.com/p.jpg' },
    productId: '123',
    title: 'Item',
    description: 'Desc',
    currencyCode: 'USD',
    priceAmount1000: 10000,
    retailerId: 'shop',
    url: 'https://example.com'
  },
  businessOwnerJid: '123@s.whatsapp.net'
})

await sock.sendMessage(jid, {
  groupInvite: {
    inviteCode: 'CODE',
    inviteExpiration: Date.now() + 86400000,
    groupJid: '123@g.us',
    groupName: 'Group',
    caption: 'Join'
  }
})
```

#### Edit / delete

```js
await sock.sendMessage(jid, { text: 'edited', edit: message.key })
await sock.sendMessage(jid, { delete: message.key })
```

#### Common options

```js
await sock.sendMessage(jid, { text: 'hi' }, {
  quoted: message,
  ephemeralExpiration: 604800,
  viewOnce: true,
  backgroundColor: '#FF5733',
  font: 1
})
```

| Flag | Effect |
| --- | --- |
| `ai: true` | AI icon |
| `ephemeral` | Disappearing message wrapper |
| `viewOnce` / `viewOnceV2` / `viewOnceV2Extension` | View-once wrappers |
| `spoiler` | Spoiler media |
| `groupStatus` | Treat as group status payload |
| `isLottie` | Lottie sticker path |
| `mentionAll` | Mention every group participant |
| `secureMetaServiceLabel` | Secure meta service label |
| `raw` | Pass a raw protobuf object (use carefully) |

---

### 📁 Media

```js
await sock.sendMessage(jid, {
  image: { url: './pic.jpg' },
  caption: 'Caption'
})

await sock.sendMessage(jid, {
  video: fs.readFileSync('./clip.mp4'),
  caption: 'Video',
  gifPlayback: false
})

await sock.sendMessage(jid, {
  audio: { url: './voice.ogg' },
  mimetype: 'audio/ogg; codecs=opus',
  ptt: true
})

await sock.sendMessage(jid, {
  document: { url: './file.pdf' },
  mimetype: 'application/pdf',
  fileName: 'file.pdf'
})

await sock.sendMessage(jid, {
  sticker: { url: './sticker.webp' }
})

// Album
await sock.sendMessage(jid, {
  album: [
    { image: { url: './1.jpg' }, caption: '1' },
    { video: { url: './2.mp4' }, caption: '2' }
  ]
})

// Sticker pack
await sock.sendMessage(jid, {
  stickerPack: {
    name: 'Pack',
    publisher: 'Synacwave',
    stickers: [/* sticker buffers / paths */]
  }
})
```

Helpers:

```js
await sock.sendImage(jid, image, 'caption')
await sock.sendVideo(jid, video, 'caption')
await sock.sendAudio(jid, audio, { ptt: true })
await sock.sendSticker(jid, sticker)
await sock.sendPremiumSticker(jid, sticker)
```

---

### 👉🏻 Interactive

```js
// Buttons
await sock.sendMessage(jid, {
  text: 'Choose',
  footer: 'Footer',
  buttons: [
    { buttonId: 'a', buttonText: { displayText: 'A' }, type: 1 },
    { buttonId: 'b', buttonText: { displayText: 'B' }, type: 1 }
  ],
  headerType: 1
})

// List
await sock.sendMessage(jid, {
  text: 'Menu',
  footer: 'Footer',
  title: 'Title',
  buttonText: 'Open',
  sections: [{
    title: 'Section',
    rows: [
      { title: 'Row 1', rowId: 'r1', description: 'Desc' },
      { title: 'Row 2', rowId: 'r2' }
    ]
  }]
})

// Native flow / interactive
await sock.sendMessage(jid, {
  interactiveMessage: {
    body: { text: 'Body' },
    footer: { text: 'Footer' },
    header: { title: 'Header', hasMediaAttachment: false },
    nativeFlowMessage: {
      buttons: [{
        name: 'single_select',
        buttonParamsJson: JSON.stringify({
          title: 'Select',
          sections: [{ title: 'S', rows: [{ id: '1', title: 'One' }] }]
        })
      }]
    }
  }
})
```

---

### 🔗 Link preview

Native path on `sendMessage` plus high-quality helpers.

#### Force / disable / custom

```js
await sock.sendMessage(jid, {
  text: 'https://github.com/Synacwave/baileys',
  linkPreview: true
})

await sock.sendMessage(jid, {
  text: 'https://example.com',
  linkPreview: false
})

await sock.sendMessage(jid, {
  text: 'https://example.com',
  linkPreview: {
    'matched-text': 'https://example.com',
    title: 'Example',
    description: 'Custom description',
    jpegThumbnail: imageBuffer,
    previewType: 0
  }
})
```

| Value | Behaviour |
| --- | --- |
| `undefined` | Auto when `link-preview-js` is installed |
| `true` | Force enhanced resolution (sites, WA invites, channels) |
| `false` / `null` | No preview |
| `object` | Use provided metadata |

#### High-quality API

```js
await sock.sendHighQualityPreview(
  jid,
  'Check https://github.com/Synacwave/baileys'
)

await sock.sendHighQualityPreview(jid, 'https://chat.whatsapp.com/INVITECODE', {
  title: 'Custom title',
  description: 'Custom description'
})

const preview = await sock.resolveLinkPreview('https://example.com')
const built = await sock.buildLinkPreview('https://www.whatsapp.com/channel/CODE')
```

Handles regular sites, WA group invites, WA channels, and direct image URLs. Peer: `link-preview-js` >= 3.

---

### 📍 Location button card

Exact `buttonsMessage` + nested `locationMessage` (`headerType: 6`) with `biz` / `native_flow` additional nodes.

```js
await sock.sendLocationButtonCard(jid, {
  text: 'Hello 👋\n\nWelcome to *SYNACWAVE*\n\nTap a button below.',
  footer: '© SYNACWAVE • FREE',
  location: {
    latitude: 0,
    longitude: 0,
    name: 'SYNACWAVE',
    address: '© SYNACWAVE',
    thumbnail: thumbnailBuffer // optional JPEG buffer
  },
  buttons: [
    { id: '.menu', text: '📂 Full Menu' },
    { id: '.ping', text: '🏓 Ping' },
    { id: '.owner', text: '👑 Owner' }
  ]
})

// Build only (no send)
const msg = sock.generateLocationButtonCard(jid, {
  text: 'Body',
  footer: 'Footer',
  location: { latitude: 1.2, longitude: 3.4, name: 'HQ' },
  buttons: [{ id: 'ok', text: 'OK' }]
})
// msg.key, msg.message, msg.additionalNodes
```

Private chats get an extra `{ tag: 'bot', attrs: { biz_bot: '1' } }` node. Groups do not.

---

### 🧑‍✈️ Group status & stories

#### Group status (ring metadata)

```js
await sock.sendGroupStatusMessage(groupJid, {
  text: 'Hello group status'
}, {
  ringName: 'Synacwave',
  ringEmoji: '🪼',
  ringColor: 'purple' // or palette key / hex
})

await sock.sendGroupStatusMessage(groupJid, {
  image: { url: './status.jpg' },
  caption: 'Photo status'
}, {
  ringName: 'Crew',
  ringEmoji: '🔥',
  ringColor: 'orange'
})
```

#### Close friends style

```js
await sock.sendGroupStatusMessageClosefriends(groupJid, {
  text: 'Close friends only 💜'
})

// or explicit options
await sock.sendGroupStatusMessageClosefriends(groupJid, {
  image: { url: './cf.jpg' },
  caption: 'CF drop'
}, {
  ringName: 'Close Friends',
  ringEmoji: '💜',
  ringColor: 'purple',
  audienceType: 2
})
```

#### Broadcast status (contacts list)

```js
await sock.sendStatus(
  { text: 'My status' },
  {
    statusJidList: [
      '123@s.whatsapp.net',
      '456@s.whatsapp.net'
    ],
    backgroundColor: '#FF5733',
    font: 1
  }
)
```

#### Helpers

```js
const ctx = sock.buildGroupStatusContextInfo({
  ringName: 'Synacwave',
  ringEmoji: '🪼',
  ringColor: 'purple'
})

console.log(sock.STATUS_RING_PALETTE)
```

Also works via content flag:

```js
await sock.sendMessage(groupJid, {
  text: 'Status via flag',
  groupStatus: true
}, {
  backgroundColor: '#111111'
})
```

> Client rendering of custom rings can vary by WhatsApp version. Protocol fields are sent as documented.

---

### 😁 Sticker reaction

Sticker-as-reaction using message association type 11.

```js
await sock.sendStickerReaction(
  jid,
  parentMessage.key,   // message being reacted to
  stickerMessage,      // stickerMessage object or full WAMessage
  { count: 1 }
)

// burst
await sock.sendStickerReaction(jid, parentMessage.key, stickerMessage, {
  count: 3,
  delayMs: 250
})

const payload = sock.buildStickerReactionPayload(parentMessage.key, stickerMessage)
const isReaction = sock.isStickerReactionMessage(incoming)
```

---

### 👁️ View-once text

Dedicated helpers (beyond media `viewOnce` flags):

```js
await sock.sendViewOnceText(jid, 'Secret text 👀')
await sock.sendViewOnceTextMessage(jid, 'Alias of sendViewOnceText')
await sock.sendVotext(jid, 'Short alias')
```

---

### 🔊 Sound & premium stickers

Sound stickers attach Opus audio on sticker field 26.

```js
await sock.sendSoundSticker(jid, {
  sticker: fs.readFileSync('./sticker.webp'),
  audio: fs.readFileSync('./sound.ogg'), // Ogg Opus required
  mimetype: 'audio/ogg; codecs=opus',
  seconds: 3,
  isAnimated: true
})

// or via sendMessage shape
await sock.sendMessage(jid, {
  sticker: stickerBuffer,
  audioMessage: {
    buffer: audioBuffer,
    mimetype: 'audio/ogg; codecs=opus',
    seconds: 3
  }
})

await sock.sendPremiumSticker(jid, stickerBuffer)
```

---

### 🎨 Chat themes

```js
await sock.setChatTheme(jid, { color: 'red' })
await sock.setChatThemeColor(jid, 'blue')
await sock.setChatBubbleScheme(jid, 'schemeName')
await sock.setChatWallpaper(jid, imageBufferOrPath)
await sock.clearChatTheme(jid)

const diag = sock.getChatThemeDiagnostics()
```

Presets / colors are exported from the library (`CHAT_THEME_COLORS`, `CHAT_THEME_PRESETS`, `CHAT_BUBBLE_SCHEMES`). Client support depends on WhatsApp version.

---

### ✨ Rich / unified responses

```js
await sock.sendRichMessage(jid, content, options)
await sock.sendUnifiedResponse(jid, content, options)

await sock.sendRichText(jid, 'Hello with rich chrome')
await sock.sendRichImage(jid, 'https://example.com/img.jpg', { caption: 'Cap' })
await sock.sendRichLink(jid, { text: 'Open', url: 'https://example.com' })
await sock.sendRichAIResponse(jid, {
  richResponse: [/* rich submessages */]
})
await sock.sendRichTextCopy(jid, 'Copy this', { copy: 'payload' })
```

Social profile sections helper:

```js
import { buildSocialProfileSections } from '@synacwave/baileys'

const sections = buildSocialProfileSections({
  platform: 'instagram',
  username: 'synacwave',
  fullName: 'Synacwave',
  verified: false
})
```

---

### 📣 Newsletter

```js
await sock.newsletterCreate('Name', 'Description')
await sock.newsletterMetadata('invite', 'CODE')
await sock.newsletterMetadata('jid', '123@newsletter')
await sock.newsletterFollow('123@newsletter')
await sock.newsletterUnfollow('123@newsletter')
await sock.newsletterMute('123@newsletter')
await sock.newsletterUnmute('123@newsletter')
await sock.newsletterUpdateName('123@newsletter', 'New name')
await sock.newsletterUpdateDescription('123@newsletter', 'New desc')
await sock.newsletterReactMessage('123@newsletter', 'serverMsgId', '👍')
```

Media to newsletter works with the upstream media upload fixes from the itsliaaa line.

---

### 👥 Groups & communities

```js
await sock.groupCreate('Name', ['123@s.whatsapp.net'])
await sock.groupMetadata(groupJid)
await sock.groupParticipantsUpdate(groupJid, [jid], 'add') // add | remove | promote | demote
await sock.groupUpdateSubject(groupJid, 'New subject')
await sock.groupUpdateDescription(groupJid, 'New description')
await sock.groupSettingUpdate(groupJid, 'announcement')
await sock.groupInviteCode(groupJid)
await sock.groupAcceptInvite('CODE')
await sock.groupRevokeInvite(groupJid)
await sock.groupLeave(groupJid)

// Meta AI participant helpers
await sock.hasMetaAI(groupJid)
await sock.addMetaAI(groupJid)
await sock.removeMetaAI(groupJid)
```

Community APIs follow the upstream communities socket (`makeCommunitiesSocket` layer).

---

### 👤 Profile & privacy

```js
await sock.queryProfilePictureUrl(jid, 'image')
await sock.updateProfilePicture(jid, imageBuffer)
await sock.removeProfilePicture(jid)
await sock.updateProfileName('Name')
await sock.updateProfileStatus('About')

await sock.fetchBlocklist()
await sock.updateBlockStatus(jid, 'block') // or 'unblock'
await sock.fetchPrivacySettings()
await sock.updateStatusPrivacy(['contacts'])
await sock.updateOnlinePrivacy('all')
await sock.updateLastSeenPrivacy('contacts')
await sock.updateProfilePicturePrivacy('contacts')
```

---

### 🧰 Bot helpers

```js
await sock.reply(message, 'Quick reply')
await sock.sendText(jid, 'Text')
await sock.sendReact(message, '🔥')

const ctx = await sock.getMessageContext(message)
const text = sock.getMessageText(message)
const type = sock.getMessageType(message)
const quoted = sock.getQuotedMessage(message)
const mentions = sock.getMentions(message)
const isVO = sock.isViewOnce(message)
const media = await sock.getMediaBuffer(message)

const botJid = sock.getBotJid()
const fromBot = sock.isFromBot(message)
const admin = await sock.isGroupAdmin(groupJid, jid)
const mention = sock.formatMention(jid)

await sock.addToFavorites([jid], { current: existingFavoriteJids })
await sock.removeFromFavorites([jid], { current: existingFavoriteJids })
```

---

### 📡 Events

```js
sock.ev.on('connection.update', (u) => {})
sock.ev.on('creds.update', (c) => {})
sock.ev.on('messages.upsert', ({ messages, type }) => {})
sock.ev.on('messages.update', (updates) => {})
sock.ev.on('messages.delete', (item) => {})
sock.ev.on('messages.reaction', (reactions) => {})
sock.ev.on('presence.update', (p) => {})
sock.ev.on('chats.upsert', (chats) => {})
sock.ev.on('chats.update', (chats) => {})
sock.ev.on('chats.delete', (ids) => {})
sock.ev.on('contacts.upsert', (contacts) => {})
sock.ev.on('contacts.update', (contacts) => {})
sock.ev.on('groups.upsert', (groups) => {})
sock.ev.on('groups.update', (updates) => {})
sock.ev.on('group-participants.update', (u) => {})
sock.ev.on('blocklist.set', (b) => {})
sock.ev.on('blocklist.update', (b) => {})
sock.ev.on('call', (calls) => {})
```

---

### 📦 Fork base

This package is based on:

- [WhiskeySockets/Baileys](https://github.com/WhiskeySockets/Baileys)
- [@itsliaaa/baileys](https://github.com/itsliaaa/baileys)

Protocol buffers via community WAProto definitions.

### 📣 Credits

Full credit to the original maintainers and contributors of Baileys:

- [adiwajshing](https://github.com/adiwajshing)
- [purpshell](https://github.com/purpshell)
- [jlucaso1](https://github.com/jlucaso1)
- [WhiskeySockets](https://github.com/WhiskeySockets)

This line includes enhancements from [Lia Wynn / @itsliaaa](https://github.com/itsliaaa).

Synacwave-specific additions in this package: sound stickers, chat themes, group status helpers (incl. close friends), sticker reactions, location button cards, enhanced link preview, view-once text helpers, and bot convenience APIs.

> [!CAUTION]
> ⚠️ **Modification, removal, or misrepresentation of these credits is strictly prohibited. Any redistribution or fork must preserve this section in its original form without exception.**
