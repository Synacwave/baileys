# 🌊 @synacwave/baileys

[![Logo](https://i.ibb.co/gbjjJDmL/photo-2026-10-05-10-49-04-7693134064701669408.jpg)](https://www.npmjs.com/package/@synacwave/baileys)

<p align="center">
   Baileys fork with sound stickers, chat themes, group status, location button cards, link preview controls, and production-oriented bot helpers.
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

### ✨ Highlights

- 🚫 No obfuscation. Readable and auditable.
- 🧩 Sound stickers, chat themes / wallpapers, group status, sticker reactions.
- 📍 Location button cards (`sendLocationButtonCard`).
- 🔗 Explicit `linkPreview: true | false | object` on `sendMessage`.
- 🤖 Convenience helpers for bots (context, mentions, Meta AI, favorites, rich responses).

> [!NOTE]
> This is a fork. Upstream credit belongs to [WhiskeySockets/Baileys](https://github.com/WhiskeySockets/Baileys) and [@itsliaaa/baileys](https://github.com/itsliaaa/baileys).

### 📋 Table of Contents

- [📥 Installation](#-installation)
- [🌐 Connect](#-connect)
- [🔗 Link Preview](#-link-preview)
- [📍 Location Button Card](#-location-button-card)
- [🧩 Synacwave APIs](#-synacwave-apis)
- [📦 Fork base](#-fork-base)
- [📣 Credits](#-credits)

### 📥 Installation

```bash
npm install @synacwave/baileys
```

```json
"dependencies": {
  "@synacwave/baileys": "latest"
}
```

Optional peers: `sharp` / `jimp` / `@napi-rs/image`, `link-preview-js`, `audio-decode`, `better-sqlite3`.

#### 🧩 Import

```js
import makeWASocket, {
  useMultiFileAuthState,
  generateLocationButtonCard,
  buildLocationButtonCardPayload
} from '@synacwave/baileys'
```

### 🌐 Connect

```js
import makeWASocket, { useMultiFileAuthState, DisconnectReason } from '@synacwave/baileys'
import { Boom } from '@hapi/boom'
import pino from 'pino'

const logger = pino({ level: 'silent' })

const connect = async () => {
  const { state, saveCreds } = await useMultiFileAuthState('session')
  const sock = makeWASocket({ logger, auth: state })

  sock.ev.on('creds.update', saveCreds)
  sock.ev.on('connection.update', async (update) => {
    const { connection, lastDisconnect } = update
    if (connection === 'close') {
      const shouldReconnect =
        new Boom(lastDisconnect?.error)?.output?.statusCode !== DisconnectReason.loggedOut
      if (shouldReconnect) connect()
    } else if (connection === 'open') {
      console.log('connected')
    }
  })
}

connect()
```

All Synacwave helpers are attached to the socket returned by `makeWASocket`.

### 🔗 Link Preview

Works on normal text messages through `sock.sendMessage`.

#### Force preview

```js
await sock.sendMessage(jid, {
  text: 'Check this out https://github.com/Synacwave/baileys',
  linkPreview: true
})
```

#### Disable preview

```js
await sock.sendMessage(jid, {
  text: 'https://example.com',
  linkPreview: false
})
```

#### Custom preview object

```js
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
| `undefined` | Upstream auto-preview when `link-preview-js` is available |
| `true` | Force generation via `getUrlInfo` |
| `false` / `null` | No preview |
| `object` | Use the provided metadata as-is |

> High-quality thumbnails use `waUploadToServer` when available.

#### High-quality preview API

```js
await sock.sendHighQualityPreview(
  jid,
  'Visit https://github.com/Synacwave/baileys'
)

await sock.sendHighQualityPreview(jid, 'https://chat.whatsapp.com/INVITECODE', {
  title: 'Custom title',
  description: 'Custom description'
})
```

Helpers (also exported from the package):

```js
import { resolveLinkPreview, buildLinkPreview, detectFirstUrl } from '@synacwave/baileys'

const preview = await sock.resolveLinkPreview('https://example.com')
const built = await sock.buildLinkPreview('https://chat.whatsapp.com/CODE')
```

Special URL handling:

- Regular websites (Open Graph / Twitter Card via `link-preview-js` + HTML fallback)
- WhatsApp group invite links (`groupGetInviteInfo` + profile picture)
- WhatsApp channel links (`newsletterMetadata`)
- Direct image URLs

Peer dependency: `link-preview-js` **>= 3.0.0** (v3, v5, and v6 are accepted).



### 📍 Location Button Card

Sends the exact `buttonsMessage` + `locationMessage` (headerType `6`) structure used by WhatsApp interactive location cards, including the required `biz` / `native_flow` additional nodes.

#### Send

```js
await sock.sendLocationButtonCard(jid, {
  text: 'Hello 👋\n\nWelcome to *SYNACWAVE*\n\nTap a button below to continue.',
  footer: '© SYNACWAVE • FREE',
  location: {
    latitude: 0,
    longitude: 0,
    name: 'SYNACWAVE',
    address: '© SYNACWAVE',
    thumbnail: thumbnailBuffer
  },
  buttons: [
    { id: '.menu', text: '📂 Full Menu' },
    { id: '.ping', text: '🏓 Ping' },
    { id: '.owner', text: '👑 Owner' }
  ]
})
```

#### Generate only (no send)

```js
const msg = sock.generateLocationButtonCard(jid, {
  text: 'Hello',
  footer: 'footer',
  location: { latitude: 0, longitude: 0, name: 'X', address: 'Y', thumbnail },
  buttons: [{ id: '.menu', text: 'Menu' }]
})
// msg.key, msg.message, msg.additionalNodes
```

#### Payload shape (internal)

```js
{
  buttonsMessage: {
    buttons: [{ buttonId, buttonText: { displayText }, type: 1 }],
    locationMessage: {
      degreesLatitude,
      degreesLongitude,
      name,
      address,
      jpegThumbnail
    },
    header: 'locationMessage',
    contentText,
    footerText,
    headerType: 6
  }
}
```

Private chats also receive `{ tag: 'bot', attrs: { biz_bot: '1' } }`. Groups do not.

### 🧩 Synacwave APIs

#### Sound stickers

```js
await sock.sendSoundSticker(jid, {
  sticker: { url: './sticker.webp' },
  audio: audioBuffer,
  mimetype: 'audio/ogg; codecs=opus',
  seconds: 3
})
```

#### Chat themes

```js
await sock.setChatTheme(jid, 'red')
await sock.setChatThemeColor(jid, '#FF0000')
await sock.setChatBubbleScheme(jid, 'Emerald@Minimal')
await sock.setChatWallpaper(jid, imageBuffer)
await sock.clearChatTheme(jid)
```

#### Group / broadcast status

```js
await sock.sendGroupStatusMessage(groupJid, { image: { url }, caption: 'hi' })
await sock.sendStatus({ text: 'story' }, { statusJidList: [jid] })
```

#### Sticker reaction

```js
await sock.sendStickerReaction(jid, {
  key: message.key,
  sticker: { url: './react.webp' }
})
```

#### View-once text

```js
await sock.sendViewOnceText(jid, 'secret')
// aliases: sendViewOnceTextMessage, sendVotext
```

#### Bot helpers

```js
const text = sock.getMessageText(msg)
const ctx = await sock.getMessageContext(msg)
const buf = await sock.getMediaBuffer(msg)
await sock.reply(msg, 'pong')
await sock.sendText(jid, 'hello')
```

#### Meta AI in groups

```js
await sock.addMetaAI(groupJid)
await sock.removeMetaAI(groupJid)
const has = await sock.hasMetaAI(groupJid)
```

#### Favorites

```js
await sock.addToFavorites(jid)
await sock.removeFromFavorites(jid)
```

Core `sock.sendMessage`, media, interactive, newsletter, groups, communities, business and privacy APIs follow upstream Baileys / @itsliaaa/baileys behaviour.

### 📦 Fork base

- Base: [@itsliaaa/baileys](https://github.com/itsliaaa/baileys)
- Upstream: [WhiskeySockets/Baileys](https://github.com/WhiskeySockets/Baileys)

### 📣 Credits

Protocol definitions via [wppconnect-team/wa-proto](https://github.com/wppconnect-team/wa-proto).

Original Baileys maintainers and contributors:

- [purpshell](https://github.com/purpshell)
- [jlucaso1](https://github.com/jlucaso1)
- [adiwajshing](https://github.com/adiwajshing)

Fork lineage and additional work by [Lia Wynn / itsliaaa](https://github.com/itsliaaa).

Synacwave-specific APIs and packaging by [Synacwave](https://github.com/Synacwave).
