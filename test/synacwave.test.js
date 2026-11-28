// Run with: npm install && npm test   (needs the package dependencies installed)
import test from 'node:test';
import assert from 'node:assert/strict';
import makeWASocket, { Browsers, proto, MEDIA_HKDF_KEY_MAPPING, MEDIA_PATH_MAP, buildChatThemeSetting, verifyChatThemeEncoding, verifySoundStickerWire, parseThemeColor, isAnimatedWebP, isOggOpus, getMessageText, getMentions, isViewOnce, buildMessageContext, downloadRemoteMedia } from '../lib/index.js';

const audioMsg = () => ({ url: 'https://mmg.whatsapp.net/a', directPath: '/a', mimetype: 'audio/ogg; codecs=opus', ptt: false, seconds: 3, fileLength: 10, mediaKey: Buffer.alloc(32, 1), fileSha256: Buffer.alloc(32, 2), fileEncSha256: Buffer.alloc(32, 3) });
const stickerMsg = (extra = {}) => ({ url: 'https://mmg.whatsapp.net/s', directPath: '/s', mimetype: 'image/webp', fileLength: 10, mediaKey: Buffer.alloc(32, 4), fileSha256: Buffer.alloc(32, 5), fileEncSha256: Buffer.alloc(32, 6), isAnimated: true, ...extra });

test('StickerMessage keeps embedded AudioMessage on the wire (field 26)', () => {
    const { audioBytes, bytes } = verifySoundStickerWire({ stickerMessage: stickerMsg({ audioMessage: audioMsg() }) });
    assert.ok(audioBytes.length > 0);
    const back = proto.Message.decode(bytes);
    assert.equal(back.stickerMessage.audioMessage.mimetype, 'audio/ogg; codecs=opus');
    assert.equal(back.stickerMessage.audioMessage.seconds, 3);
});

test('premium field 24 is written as 0 next to field 26, but an explicit value is preserved', () => {
    const enc = (m) => Buffer.from(proto.Message.StickerMessage.encode(proto.Message.StickerMessage.fromObject(m)).finish());
    assert.ok(enc(stickerMsg({ audioMessage: audioMsg() })).includes(Buffer.from([0xc0, 0x01, 0x00])));
    assert.ok(enc(stickerMsg({ audioMessage: audioMsg(), premium: 1 })).includes(Buffer.from([0xc0, 0x01, 0x01])));
});

test('ordinary stickers and audio messages are unchanged', () => {
    const s = proto.Message.decode(proto.Message.encode(proto.Message.fromObject({ stickerMessage: stickerMsg() })).finish());
    assert.equal(s.stickerMessage.audioMessage, null);
    const a = proto.Message.decode(proto.Message.encode(proto.Message.fromObject({ audioMessage: audioMsg() })).finish());
    assert.equal(a.audioMessage.seconds, 3);
});

test('ProtocolMessage type 34 with solid colour round-trips', () => {
    const setting = buildChatThemeSetting({ color: 'purple' });
    const { decoded } = verifyChatThemeEncoding(setting);
    assert.equal(decoded.solidColor.backgroundLightArgb >>> 0, 0xff800080);
    assert.equal(decoded.solidColor.isDoodleEnabled, true);
});

test('bubble scheme, custom wallpaper and clear serialise', () => {
    assert.equal(verifyChatThemeEncoding(buildChatThemeSetting({ scheme: 'Emerald@Minimal' })).decoded.colorSchemeId, 'Emerald@Minimal');
    const w = { directPath: '/w', mediaKey: Buffer.alloc(32, 1), fileEncSha256: Buffer.alloc(32, 2), fileSha256: Buffer.alloc(32, 3) };
    const d = verifyChatThemeEncoding(buildChatThemeSetting({ wallpaper: w })).decoded;
    assert.equal(d.customImage.directPath, '/w');
    assert.equal(verifyChatThemeEncoding(buildChatThemeSetting({ clear: true })).decoded.clearTheme, true);
});

test('theme input validation', () => {
    assert.throws(() => buildChatThemeSetting({ color: 'not-a-colour' }));
    assert.throws(() => buildChatThemeSetting({}));
    assert.equal(parseThemeColor('#00FF7F'), 0x00ff7f);
});

test('other ProtocolMessage types still encode', () => {
    const m = proto.Message.fromObject({ protocolMessage: { type: proto.Message.ProtocolMessage.Type.REVOKE, key: { id: 'X', remoteJid: 'a@s.whatsapp.net' } } });
    assert.equal(proto.Message.decode(proto.Message.encode(m).finish()).protocolMessage.key.id, 'X');
});

test('wallpaper media mappings exist', () => {
    assert.ok(MEDIA_HKDF_KEY_MAPPING['chat-wallpaper-image']);
    assert.ok(MEDIA_PATH_MAP['chat-wallpaper-image']);
});

test('Browsers presets', () => {
    assert.equal(typeof Browsers.android, 'function');
    const t = Browsers.android('Chrome');
    assert.equal(t.length, 3);
    for (const k of ['ubuntu', 'macOS', 'baileys', 'windows', 'appropriate']) assert.equal(Browsers[k]('Chrome').length, 3);
});

test('detectors', () => {
    const riff = Buffer.alloc(32); riff.write('RIFF', 0); riff.write('WEBP', 8); riff.write('VP8X', 12); riff[20] = 2;
    assert.equal(isAnimatedWebP(riff), true);
    riff[20] = 0;
    assert.equal(isAnimatedWebP(riff), false);
    assert.equal(isOggOpus(Buffer.concat([Buffer.from('OggS'), Buffer.alloc(40), Buffer.from('OpusHead')])), true);
    assert.equal(isOggOpus(Buffer.from('nope')), false);
});

test('message helpers', () => {
    const msg = { key: { remoteJid: '1@g.us', participant: '2@s.whatsapp.net', id: 'A' }, message: { extendedTextMessage: { text: 'hi @3', contextInfo: { mentionedJid: ['3@s.whatsapp.net'], stanzaId: 'Q', quotedMessage: { conversation: 'old' } } } } };
    assert.equal(getMessageText(msg), 'hi @3');
    assert.deepEqual(getMentions(msg), ['3@s.whatsapp.net']);
    const ctx = buildMessageContext(msg, '9@s.whatsapp.net');
    assert.equal(ctx.isGroup, true); assert.equal(ctx.isReply, true); assert.equal(ctx.quotedText, 'old');
    assert.equal(isViewOnce({ message: { viewOnceMessageV2: { message: { imageMessage: {} } } } }), true);
});

test('remote media blocks private hosts', async () => {
    await assert.rejects(() => downloadRemoteMedia('http://127.0.0.1/x'));
    await assert.rejects(() => downloadRemoteMedia('file:///etc/passwd'));
});

test('socket exposes the new APIs (no network needed)', async () => {
    const sock = makeWASocket({ logger: { level: 'silent', child() { return this; }, info() {}, debug() {}, warn() {}, error() {}, trace() {} } });
    for (const k of ['sendPremiumSticker', 'addMetaAI', 'removeMetaAI', 'hasMetaAI', 'sendSoundSticker', 'setChatTheme', 'clearChatTheme', 'setChatWallpaper', 'reply', 'getMessageContext']) assert.equal(typeof sock[k], 'function', k);
    assert.equal(sock.getChatThemeDiagnostics().encoderOk, true);
    sock.end?.(undefined);
});

test('premium sticker flag survives encoding', () => {
    const b = proto.Message.decode(proto.Message.encode(proto.Message.fromObject({ stickerMessage: { ...stickerMsg(), premium: 1 } })).finish());
    assert.equal(b.stickerMessage.premium, 1);
});

test('Meta AI participant detection', async () => {
    const { isMetaAiParticipant } = await import('../lib/index.js');
    assert.equal(isMetaAiParticipant({ id: '867051314767696@bot' }), true);
    assert.equal(isMetaAiParticipant({ id: '2348000000000@s.whatsapp.net' }), false);
});
