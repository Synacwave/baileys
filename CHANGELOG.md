# Changelog

## 0.4.4

- Full README: every public API documented in itsliaaa-style sections with examples
- Bind missing socket APIs: `sendGroupStatusMessage`, `sendGroupStatusMessageClosefriends`, `sendStatus`, `sendStickerReaction` and helpers
- npm `repository` / `homepage` / `bugs` aligned to https://github.com/Synacwave/baileys

## 0.4.3

### Fixed
- Peer dependency `link-preview-js` widened to `>=3.0.0` (supports v3 / v5 / v6; resolves npm ERESOLVE with link-preview-js@5).

### Added
- Enhanced link preview pipeline: `sendHighQualityPreview`, `resolveLinkPreview`, `buildLinkPreview`, invite/channel metadata resolvers, page metadata cache.
- `linkPreview: true` on `sendMessage` uses enhanced resolution (WA invite / channel aware).

# Changelog

## 0.4.0

Fork of @itsliaaa/baileys 0.3.18-final.

### Added

- Group status APIs: `sendGroupStatusMessage`, `sendGroupStatusMessageClosefriends` with configurable ring name/emoji/colour (`statusAudienceMetadata`).
- Broadcast status helper: `sendStatus` (requires `statusJidList`).
- Sticker reaction API: `sendStickerReaction` using `messageAssociation.associationType = 11`.
- Helpers: `buildGroupStatusContextInfo`, `buildStickerReactionPayload`, `extractStickerMessage`, `isStickerReactionMessage`.


- `StickerMessage.audioMessage` (protobuf field 26) for sound stickers.
- Chat theme / wallpaper support (ProtocolMessage type 34, solid colour ARGB fields, wallpaper media mapping).
- Socket methods: `sendSoundSticker`, `sendPremiumSticker`, `setChatTheme`, `setChatThemeColor`, `setChatBubbleScheme`, `setChatWallpaper`, `clearChatTheme`, `getChatThemeDiagnostics`.
- View-once text: `sendViewOnceText`, `sendViewOnceTextMessage`, `sendVotext` with ordered payload strategies.
- Rich / unified response helpers: `sendUnifiedResponse`, `sendRichMessage`, `sendRichAIResponse`, `sendRichText`, `sendMarkdownQuote`, `sendRichImage`, `sendRichLink`, `sendTable`, `sendList`, `sendCodeBlock`, `sendLatex`, `sendButtons`, `sendNativeFlow`, and related.
- Album and video-grid helpers: `sendAlbumMessage`, `sendVideoGridMessage`.
- Social profile cards: `sendInstagramProfile`, `sendFacebookProfile`, `sendTikTokProfile`, `sendYouTubeProfile`, `sendXProfile`, `sendSocialProfile`.
- Favorites: `addToFavorites`, `removeFromFavorites`.
- Meta AI group helpers: `addMetaAI`, `removeMetaAI`, `hasMetaAI`.
- Message / bot helpers: `getMessageContext`, `getMessageText`, `getMessageType`, `getMentions`, `getQuotedMessage`, `getMediaBuffer`, `isViewOnce`, `isFromBot`, `getBotJid`, `isGroupAdmin`, `formatMention`.
- TypeScript declarations for the new surface.
- Local tests under `test/`.

### Changed

- Package name `@synacwave/baileys`.
- README rewritten as a full API reference.

### Notes

- Client-side rendering of new message types is not verified by the test suite.

## 0.4.2

### Added

- `sendLocationButtonCard` / `generateLocationButtonCard` — buttonsMessage + locationMessage (headerType 6) with biz/native_flow additional nodes.
- Boolean `linkPreview: true | false` support on text `sendMessage` (object and auto behaviour unchanged).

### Docs

- README rewritten in badge / section style with package image and API examples.
- Removed upstream dump README and migration notes from package root.
