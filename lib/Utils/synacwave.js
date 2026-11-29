import { lookup } from 'dns/promises';
import { promises as fs } from 'fs';
import { isIP } from 'net';
import { Boom } from '@hapi/boom';
import { proto } from '../../WAProto/index.js';
import { jidNormalizedUser, areJidsSameUser, isJidGroup } from '../WABinary/index.js';
import { encryptedStream } from './messages-media.js';
import { generateMessageIDV2 } from './generics.js';
import { createApiWrappers } from './api-wrappers.js';
import { sendViewOnceTextWithSocket } from './view-once-text.js';
import { sendGroupStatusMessage, sendGroupStatusMessageClosefriends, sendStatus, buildGroupStatusContextInfo, STATUS_RING_PALETTE } from './status-utils.js';
import { sendStickerReaction, buildStickerReactionPayload, extractStickerMessage, isStickerReactionMessage, ASSOCIATION_TYPE_STICKER_REACTION } from './sticker-reaction.js';
import { generateWAMessageFromContent, getContentType, normalizeMessageContent, prepareWAMessageMedia, downloadMediaMessage } from './messages.js';
import { sendHighQualityPreview, resolveLinkPreview, buildLinkPreview, applyLinkPreviewOption, detectFirstUrl } from './link-preview-enhanced.js';

export const MAX_REMOTE_MEDIA_BYTES = 16 * 1024 * 1024;

export const CHAT_THEME_COLORS = {
    red: 'FF0000', green: '00FF00', blue: '0000FF', yellow: 'FFFF00',
    orange: 'FF8000', pink: 'FF69B4', purple: '800080', black: '000000',
    white: 'FFFFFF', brown: 'A52A2A', grey: '808080', gray: '808080',
    cyan: '00FFFF', lime: '00FF00', gold: 'FFD700', silver: 'C0C0C0',
    maroon: '800000', navy: '000080', teal: '008080', magenta: 'FF00FF',
    violet: '8A2BE2', indigo: '4B0082', peach: 'FFDAB9', sky: '87CEEB',
    mint: '98FF98', coral: 'FF7F50', lavender: 'E6E6FA', crimson: 'DC143C',
    turquoise: '40E0D0'
};

export const CHAT_BUBBLE_SCHEMES = {
    blue: 'Default-Blue@Minimal',
    tonal: 'Default-Blue@Tonal@Minimal',
    emerald: 'Emerald@Minimal',
    emeraldtonal: 'Emerald@Tonal@Minimal',
    pink: 'Pink@Minimal',
    red: 'Red@Minimal',
    royal: 'Royal-Blue@Minimal',
    purple: 'Tyrian-Purple@Minimal',
    green: 'WhatsApp-Green@Minimal'
};

const preset = (scheme, bgLight, bgDark, doodleLight, doodleDark) => ({ scheme, bgLight, bgDark, doodleLight, doodleDark });
export const CHAT_THEME_PRESETS = {
    blue: preset(CHAT_BUBBLE_SCHEMES.blue, 0xffe7f3fb, 0xff0b141a, 0xff7ec8e3, 0xff4a9fd8),
    tonal: preset(CHAT_BUBBLE_SCHEMES.tonal, 0xffe7f3fb, 0xff0b141a, 0xff7ec8e3, 0xff4a9fd8),
    emerald: preset(CHAT_BUBBLE_SCHEMES.emerald, 0xffe8f8ef, 0xff0b1a12, 0xff6bcf9b, 0xff3d9b6e),
    emeraldtonal: preset(CHAT_BUBBLE_SCHEMES.emeraldtonal, 0xffe8f8ef, 0xff0b1a12, 0xff6bcf9b, 0xff3d9b6e),
    pink: preset(CHAT_BUBBLE_SCHEMES.pink, 0xfffff0f5, 0xff1a0b12, 0xfff48fb1, 0xffe91e8c),
    red: preset(CHAT_BUBBLE_SCHEMES.red, 0xffffebee, 0xff1a0b0b, 0xffef9a9a, 0xffe53935),
    royal: preset(CHAT_BUBBLE_SCHEMES.royal, 0xffe8eeff, 0xff0b0f1a, 0xff90caf9, 0xff3f51b5),
    purple: preset(CHAT_BUBBLE_SCHEMES.purple, 0xfff3e5f5, 0xff120b1a, 0xffce93d8, 0xff9c27b0),
    green: preset(CHAT_BUBBLE_SCHEMES.green, 0xffe8f5e9, 0xff0b1a0f, 0xffa5d6a7, 0xff25d366)
};

export const parseThemeColor = (input) => {
    const raw = String(input ?? '').trim().toLowerCase();
    if (CHAT_THEME_COLORS[raw]) {
        return parseInt(CHAT_THEME_COLORS[raw], 16);
    }
    const hex = raw.replace(/^#/, '');
    if (/^[0-9a-f]{6}([0-9a-f]{2})?$/.test(hex)) {
        return parseInt(hex.slice(0, 6), 16);
    }
    return null;
};

const argb = (rgb) => (0xff000000 | rgb) >>> 0;
const darken = (rgb, k = 0.35) => {
    const r = Math.round(((rgb >> 16) & 255) * k);
    const g = Math.round(((rgb >> 8) & 255) * k);
    const b = Math.round((rgb & 255) * k);
    return argb((r << 16) | (g << 8) | b);
};

export const buildChatThemeSetting = (opts = {}) => {
    const settingTimestampMs = opts.timestampMs ?? Date.now();
    if (opts.clear) {
        return { settingTimestampMs, clearTheme: true };
    }
    if (opts.wallpaper) {
        const w = opts.wallpaper;
        for (const k of ['directPath', 'mediaKey', 'fileEncSha256', 'fileSha256']) {
            if (!w[k]) {
                throw new Boom(`wallpaper media descriptor is missing ${k}`, { statusCode: 400 });
            }
        }
        return { settingTimestampMs, customImage: { directPath: w.directPath, mediaKey: w.mediaKey, fileEncSha256: w.fileEncSha256, fileSha256: w.fileSha256, dimLevel: opts.dimLevel ?? 0 } };
    }
    if (opts.stockImageId) {
        return { settingTimestampMs, stockImage: { stockImageId: opts.stockImageId, dimLevel: opts.dimLevel ?? 0 } };
    }
    if (opts.scheme) {
        const key = String(opts.scheme).trim().toLowerCase().replace(/[\s_-]+/g, '');
        const p = CHAT_THEME_PRESETS[key] || Object.values(CHAT_THEME_PRESETS).find(v => v.scheme === opts.scheme);
        const base = p || { scheme: opts.scheme, bgLight: 0xffe8f4fd, bgDark: 0xff0b141a, doodleLight: 0xff7ec8e3, doodleDark: 0xff4a9fd8 };
        return {
            settingTimestampMs,
            colorSchemeId: base.scheme,
            solidColor: { backgroundLightArgb: base.bgLight >>> 0, backgroundDarkArgb: base.bgDark >>> 0, isDoodleEnabled: true, doodleLightArgb: base.doodleLight >>> 0, doodleDarkArgb: base.doodleDark >>> 0 }
        };
    }
    if (opts.color) {
        const key = String(opts.color).trim().toLowerCase().replace(/[\s_-]+/g, '');
        if (CHAT_THEME_PRESETS[key]) {
            return buildChatThemeSetting({ scheme: key, timestampMs: settingTimestampMs });
        }
        const rgb = parseThemeColor(opts.color);
        if (rgb == null) {
            throw new Boom(`Invalid theme colour: ${opts.color}`, { statusCode: 400 });
        }
        const light = argb(rgb);
        const dark = darken(rgb);
        return { settingTimestampMs, solidColor: { backgroundLightArgb: light, backgroundDarkArgb: dark, isDoodleEnabled: true, doodleLightArgb: light, doodleDarkArgb: dark } };
    }
    throw new Boom('buildChatThemeSetting needs one of: color, scheme, wallpaper, stockImageId, clear', { statusCode: 400 });
};

export const verifyChatThemeEncoding = (setting) => {
    const content = { protocolMessage: { type: 34, chatThemeSetting: setting } };
    const bytes = proto.Message.encode(proto.Message.fromObject(content)).finish();
    const back = proto.Message.decode(bytes);
    const pm = back.protocolMessage;
    if (!pm || pm.type !== 34 || !pm.chatThemeSetting) {
        throw new Boom('chatThemeSetting did not survive protobuf encoding', { statusCode: 500 });
    }
    return { bytes, decoded: pm.chatThemeSetting };
};

export const uploadChatWallpaper = async (sock, image, { logger } = {}) => {
    if (typeof sock.waUploadToServer !== 'function') {
        throw new Boom('waUploadToServer is not available on this socket', { statusCode: 500 });
    }
    const media = Buffer.isBuffer(image) ? image : image;
    const enc = await encryptedStream(media, 'chat-wallpaper-image', { logger: logger || sock.logger });
    try {
        const uploaded = await sock.waUploadToServer(enc.encFilePath, { mediaType: 'chat-wallpaper-image', fileEncSha256B64: enc.fileEncSha256.toString('base64') });
        if (!uploaded?.directPath) {
            throw new Boom('Wallpaper upload returned no directPath', { statusCode: 502 });
        }
        return { directPath: uploaded.directPath, mediaKey: enc.mediaKey, fileEncSha256: enc.fileEncSha256, fileSha256: enc.fileSha256 };
    }
    finally {
        await fs.unlink(enc.encFilePath).catch(() => { });
        if (enc.originalFilePath) {
            await fs.unlink(enc.originalFilePath).catch(() => { });
        }
    }
};

export const isAnimatedWebP = (buf) => {
    if (!Buffer.isBuffer(buf) || buf.length < 21) {
        return false;
    }
    if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WEBP') {
        return false;
    }
    if (buf.toString('ascii', 12, 16) === 'VP8X') {
        return (buf[20] & 0x02) !== 0;
    }
    return buf.includes(Buffer.from('ANIM'));
};

export const isOggOpus = (buf) => Buffer.isBuffer(buf) && buf.length > 36 && buf.toString('ascii', 0, 4) === 'OggS' && buf.includes(Buffer.from('OpusHead'));

const readFields = (buf) => {
    const out = [];
    let pos = 0;
    const varint = () => { let v = 0, shift = 0, b; do { b = buf[pos++]; v += (b & 0x7f) * 2 ** shift; shift += 7; } while (b & 0x80 && pos < buf.length); return v; };
    while (pos < buf.length) {
        const tag = varint();
        const field = Math.floor(tag / 8), wire = tag & 7;
        let start = pos, end;
        if (wire === 0) { varint(); end = pos; }
        else if (wire === 1) { pos += 8; end = pos; }
        else if (wire === 2) { const len = varint(); start = pos; pos += len; end = pos; }
        else if (wire === 5) { pos += 4; end = pos; }
        else { throw new Boom(`unsupported wire type ${wire}`); }
        out.push({ field, wire, start, end });
    }
    return out;
};

export const verifySoundStickerWire = (message) => {
    const bytes = Buffer.from(proto.Message.encode(proto.Message.fromObject(message)).finish());
    const decoded = proto.Message.decode(bytes);
    if (!decoded.stickerMessage?.audioMessage) {
        throw new Boom('audioMessage was dropped during StickerMessage encoding', { statusCode: 500 });
    }
    const stickerBytes = Buffer.from(proto.Message.StickerMessage.encode(proto.Message.StickerMessage.fromObject(message.stickerMessage)).finish());
    const audioField = readFields(stickerBytes).find(f => f.field === 26 && f.wire === 2);
    if (!audioField) {
        throw new Boom('StickerMessage field 26 missing on the wire', { statusCode: 500 });
    }
    return { bytes, audioBytes: stickerBytes.subarray(audioField.start, audioField.end) };
};

const isPrivateAddress = (addr) => {
    if (isIP(addr) === 6) {
        const a = addr.toLowerCase();
        return a === '::1' || a === '::' || a.startsWith('fc') || a.startsWith('fd') || a.startsWith('fe80') || (a.startsWith('::ffff:') && isPrivateAddress(a.slice(7)));
    }
    const p = addr.split('.').map(Number);
    if (p.length !== 4 || p.some(n => Number.isNaN(n))) {
        return true;
    }
    const [a, b] = p;
    return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
};

export const downloadRemoteMedia = async (url, { maxBytes = MAX_REMOTE_MEDIA_BYTES, timeoutMs = 20000, maxRedirects = 3 } = {}) => {
    let current = new URL(url);
    for (let hop = 0; hop <= maxRedirects; hop++) {
        if (!['http:', 'https:'].includes(current.protocol)) {
            throw new Boom('Only http(s) URLs are allowed', { statusCode: 400 });
        }
        const host = current.hostname.replace(/^\[|\]$/g, '');
        const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
        if (!addrs.length || addrs.some(a => isPrivateAddress(a.address))) {
            throw new Boom('Blocked host (private or unresolved address)', { statusCode: 400 });
        }
        const res = await fetch(current, { redirect: 'manual', signal: AbortSignal.timeout(timeoutMs) });
        if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
            current = new URL(res.headers.get('location'), current);
            continue;
        }
        if (!res.ok) {
            throw new Boom(`Download failed with status ${res.status}`, { statusCode: 502 });
        }
        const declared = Number(res.headers.get('content-length') || 0);
        if (declared > maxBytes) {
            throw new Boom('Remote media exceeds size limit', { statusCode: 413 });
        }
        const chunks = [];
        let total = 0;
        for await (const chunk of res.body) {
            total += chunk.length;
            if (total > maxBytes) {
                throw new Boom('Remote media exceeds size limit', { statusCode: 413 });
            }
            chunks.push(chunk);
        }
        return Buffer.concat(chunks);
    }
    throw new Boom('Too many redirects', { statusCode: 400 });
};

const toBuffer = async (input, opts) => {
    if (Buffer.isBuffer(input)) {
        return input;
    }
    if (typeof input === 'string' && /^https?:\/\//i.test(input)) {
        return downloadRemoteMedia(input, opts);
    }
    if (input?.url && /^https?:\/\//i.test(input.url)) {
        return downloadRemoteMedia(input.url, opts);
    }
    throw new Boom('Expected a Buffer or an http(s) URL', { statusCode: 400 });
};

const unwrap = (msg) => normalizeMessageContent(msg?.message ?? msg) || {};

export const getMessageType = (msg) => getContentType(unwrap(msg));

export const getMessageText = (msg) => {
    const c = unwrap(msg);
    const t = getContentType(c);
    const m = t ? c[t] : undefined;
    if (!m) {
        return '';
    }
    if (typeof m === 'string') {
        return m;
    }
    return m.text || m.caption || m.conversation || m.selectedDisplayText || m.selectedButtonId || m.title || m.name || '';
};

const contextOf = (msg) => {
    const c = unwrap(msg);
    const t = getContentType(c);
    return t ? c[t]?.contextInfo : undefined;
};

export const getMentions = (msg) => contextOf(msg)?.mentionedJid ?? [];

export const getQuotedMessage = (msg) => {
    const ci = contextOf(msg);
    if (!ci?.quotedMessage) {
        return null;
    }
    return { key: { remoteJid: msg.key?.remoteJid, id: ci.stanzaId, participant: ci.participant, fromMe: false }, message: ci.quotedMessage };
};

export const isViewOnce = (msg) => {
    const raw = msg?.message ?? msg ?? {};
    if (raw.viewOnceMessage || raw.viewOnceMessageV2 || raw.viewOnceMessageV2Extension) {
        return true;
    }
    const c = unwrap(msg);
    const t = getContentType(c);
    return !!(t && c[t]?.viewOnce);
};

const MEDIA_TYPES = ['imageMessage', 'videoMessage', 'audioMessage', 'documentMessage', 'stickerMessage', 'ptvMessage'];
export const isMediaMessage = (msg) => MEDIA_TYPES.includes(getMessageType(msg));

export const buildMessageContext = (msg, selfJid) => {
    const chat = msg.key?.remoteJid;
    const sender = msg.key?.fromMe ? selfJid : (msg.key?.participant || msg.participant || chat);
    const quoted = getQuotedMessage(msg);
    return {
        id: msg.key?.id,
        chat,
        sender,
        fromMe: !!msg.key?.fromMe,
        isGroup: !!chat && isJidGroup(chat),
        type: getMessageType(msg),
        text: getMessageText(msg),
        mentions: getMentions(msg),
        isReply: !!quoted,
        quoted,
        quotedText: quoted ? getMessageText(quoted) : '',
        isMedia: isMediaMessage(msg),
        isViewOnce: isViewOnce(msg),
        raw: msg
    };
};

export const META_AI_JIDS = ['867051314767696@bot', '11111111111@bot', '13135550002@s.whatsapp.net'];
const META_AI_USERS = new Set(['867051314767696', '11111111111', '13135550002']);
const participantIds = (p) => [p?.id, p?.jid, p?.phoneNumber, p?.lid].filter(v => typeof v === 'string' && v);
export const isMetaAiParticipant = (p) => participantIds(p).some(id => id.endsWith('@bot') || META_AI_USERS.has(id.split('@')[0].split(':')[0]));

export const formatMention = (jid) => `@${jidNormalizedUser(jid).split('@')[0]}`;

/**
 * Build buttonsMessage with locationMessage header (headerType 6).
 * Matches the extracted WhatsApp buttons+location card structure.
 */
export const buildLocationButtonCardPayload = (options = {}) => {
    const text = options.text ?? options.contentText ?? '';
    const footer = options.footer ?? options.footerText ?? '';
    const loc = options.location || {};
    const buttons = Array.isArray(options.buttons) ? options.buttons : [];
    if (!buttons.length) {
        throw new Boom('sendLocationButtonCard requires at least one button', { statusCode: 400 });
    }
    let jpegThumbnail = loc.thumbnail ?? loc.jpegThumbnail;
    if (typeof jpegThumbnail === 'string') {
        jpegThumbnail = Buffer.from(jpegThumbnail, 'base64');
    }
    const mappedButtons = buttons.map((b, i) => ({
        buttonId: String(b.id ?? b.buttonId ?? `btn_${i}`),
        buttonText: { displayText: String(b.text ?? b.displayText ?? b.buttonText?.displayText ?? '') },
        type: 1
    }));
    return {
        buttonsMessage: {
            buttons: mappedButtons,
            locationMessage: {
                degreesLatitude: Number(loc.latitude ?? loc.degreesLatitude ?? 0),
                degreesLongitude: Number(loc.longitude ?? loc.degreesLongitude ?? 0),
                name: loc.name ?? '',
                address: loc.address ?? '',
                ...(jpegThumbnail ? { jpegThumbnail } : {})
            },
            header: 'locationMessage',
            contentText: text,
            footerText: footer,
            headerType: 6
        }
    };
};

/** Additional binary nodes required for location button cards to render as interactive. */
export const buildLocationButtonCardAdditionalNodes = (jid) => {
    const nodes = [{
        tag: 'biz',
        attrs: {},
        content: [{
            tag: 'interactive',
            attrs: { type: 'native_flow', v: '1' },
            content: [{
                tag: 'native_flow',
                attrs: { v: '9', name: 'mixed' },
                content: undefined
            }]
        }]
    }];
    if (jid && !String(jid).endsWith('@g.us')) {
        nodes.push({ tag: 'bot', attrs: { biz_bot: '1' }, content: undefined });
    }
    return nodes;
};

/**
 * Generate a location button card message without sending.
 * @returns {{ key, message, additionalNodes }}
 */
export const generateLocationButtonCard = (jid, options, sock) => {
    const payloadObject = buildLocationButtonCardPayload(options);
    const payload = proto.Message.fromObject(payloadObject);
    const additionalNodes = buildLocationButtonCardAdditionalNodes(jid);
    const msg = generateWAMessageFromContent(jid, payload, {
        userJid: sock?.user?.id,
        messageId: options?.messageId
    });
    return { ...msg, additionalNodes };
};

/**
 * Send a location-header buttons card via relayMessage + additionalNodes.
 */
export const sendLocationButtonCardWithSocket = async (sock, jid, options = {}) => {
    const generated = generateLocationButtonCard(jid, options, sock);
    await sock.relayMessage(jid, generated.message, {
        messageId: generated.key.id,
        additionalNodes: generated.additionalNodes
    });
    return generated;
};

export const extendSocket = (sock, config = {}) => {
    const selfJid = () => (sock.user?.id ? jidNormalizedUser(sock.user.id) : undefined);
    const selfLid = () => (sock.user?.lid ? jidNormalizedUser(sock.user.lid) : undefined);

    const relayTheme = async (jid, setting) => {
        verifyChatThemeEncoding(setting);
        const id = generateMessageIDV2(sock.user?.id);
        await sock.relayMessage(jid, { protocolMessage: { type: 34, chatThemeSetting: setting } }, { messageId: id, additionalAttributes: { type: 'media' } });
        return { id, setting };
    };

    const sendSoundSticker = async (jid, { sticker, audio, mimetype = 'audio/ogg; codecs=opus', seconds, isAnimated } = {}, options = {}) => {
        const stickerBuf = await toBuffer(sticker);
        const audioBuf = await toBuffer(audio);
        if (/opus/i.test(mimetype) && !isOggOpus(audioBuf)) {
            throw new Boom('audio must be an Ogg container with Opus (OpusHead not found)', { statusCode: 400 });
        }
        const upload = sock.waUploadToServer;
        const stickerUp = await prepareWAMessageMedia({ sticker: stickerBuf }, { upload, logger: sock.logger, mediaUploadTimeoutMs: config.mediaUploadTimeoutMs });
        const audioUp = await prepareWAMessageMedia({ audio: audioBuf, mimetype, ptt: false, ...(seconds != null ? { seconds } : {}) }, { upload, logger: sock.logger, mediaUploadTimeoutMs: config.mediaUploadTimeoutMs });
        const stickerMessage = stickerUp.stickerMessage;
        stickerMessage.isAnimated = isAnimated ?? isAnimatedWebP(stickerBuf);
        stickerMessage.stickerSentTs = Date.now();
        stickerMessage.audioMessage = audioUp.audioMessage;
        const full = generateWAMessageFromContent(jid, { stickerMessage }, { userJid: sock.user?.id, quoted: options.quoted, messageId: options.messageId });
        verifySoundStickerWire(full.message);
        await sock.relayMessage(jid, full.message, { messageId: full.key.id });
        return full;
    };

    const send = (jid, content, options) => sock.sendMessage(jid, content, options);

    const metaAiUpdate = async (groupJid, action, extra = []) => {
        const attempts = [];
        for (const jid of [...new Set([...extra, ...META_AI_JIDS])]) {
            try {
                const res = await sock.groupParticipantsUpdate(groupJid, [jid], action);
                const status = res?.[0]?.status != null ? String(res[0].status) : '200';
                attempts.push({ jid, status });
                if (status === '200') {
                    return { ok: true, jid, attempts };
                }
            }
            catch (error) {
                attempts.push({ jid, error: error.message });
            }
        }
        return { ok: false, attempts };
    };
    const originalSendMessage = sock.sendMessage;

    const getMediaBuffer = async (msg, { maxBytes = 64 * 1024 * 1024 } = {}) => {
        const m = unwrap(msg);
        const t = getContentType(m);
        const declared = Number(m[t]?.fileLength ?? 0);
        if (declared > maxBytes) {
            throw new Boom('Media exceeds size limit', { statusCode: 413 });
        }
        const buf = await downloadMediaMessage(msg, 'buffer', {}, { logger: sock.logger, reuploadRequest: sock.updateMediaMessage });
        if (buf.length > maxBytes) {
            throw new Boom('Media exceeds size limit', { statusCode: 413 });
        }
        return buf;
    };

    const api = {
        sendSoundSticker,
        
        setChatTheme: async (jid, value) => {
            if (value == null || (typeof value === 'string' && /^(clear|off|reset|none)$/i.test(value.trim()))) {
                return relayTheme(jid, buildChatThemeSetting({ clear: true }));
            }
            if (Buffer.isBuffer(value) || (typeof value === 'string' && /^https?:\/\//i.test(value))) {
                return relayTheme(jid, buildChatThemeSetting({ wallpaper: await uploadChatWallpaper(sock, await toBuffer(value, { maxBytes: 5 * 1024 * 1024 })) }));
            }
            if (typeof value === 'string') {
                return relayTheme(jid, buildChatThemeSetting(value.includes('@') ? { scheme: value } : { color: value }));
            }
            return relayTheme(jid, buildChatThemeSetting(value));
        },
        setChatThemeColor: (jid, color) => api.setChatTheme(jid, { color }),
        setChatBubbleScheme: (jid, scheme) => api.setChatTheme(jid, { scheme }),
        setChatWallpaper: (jid, image) => api.setChatTheme(jid, image),
        clearChatTheme: (jid) => api.setChatTheme(jid, null),
        getChatThemeDiagnostics: () => {
            const probe = buildChatThemeSetting({ color: 'red' });
            let encoderOk = false, error = null;
            try { encoderOk = !!verifyChatThemeEncoding(probe).decoded; } catch (e) { error = e.message; }
            return { encoderOk, error, type: proto.Message.ProtocolMessage.Type[34] ?? null, wallpaperMediaMapped: true, note: 'Client acceptance of themes is not verified by this library' };
        },
        getMessageContext: async (msg) => buildMessageContext(msg, selfJid()),
        getQuotedMessage, getMessageText, getMessageType, getMentions, isViewOnce, getMediaBuffer,
        getBotJid: selfJid,
        isFromBot: (msg) => !!msg.key?.fromMe || (!!msg.key?.participant && [selfJid(), selfLid()].some(j => j && areJidsSameUser(j, msg.key.participant))),
        isGroupAdmin: async (groupJid, jid) => {
            const meta = await sock.groupMetadata(groupJid);
            const p = meta.participants.find(x => [x.id, x.jid, x.lid, x.phoneNumber].some(v => v && areJidsSameUser(v, jid)));
            return p?.admin === 'admin' || p?.admin === 'superadmin';
        },
        formatMention,
        reply: (msg, text, options = {}) => send(msg.key.remoteJid, { text }, { ...options, quoted: msg }),
        sendText: (jid, text, options) => send(jid, { text }, options),
        sendReact: (msg, emoji) => send(msg.key.remoteJid, { react: { text: emoji, key: msg.key } }),
        sendImage: (jid, image, caption, options) => send(jid, { image, caption }, options),
        sendVideo: (jid, video, caption, options) => send(jid, { video, caption }, options),
        sendAudio: (jid, audio, options = {}) => send(jid, { audio, mimetype: options.mimetype || 'audio/mpeg', ptt: !!options.ptt }, options),
        sendSticker: (jid, sticker, options) => send(jid, { sticker }, options),
        
        sendPremiumSticker: (jid, sticker, options) => send(jid, { sticker, premium: 1 }, options),
        hasMetaAI: async (groupJid) => (await sock.groupMetadata(groupJid)).participants.some(isMetaAiParticipant),
        addMetaAI: (groupJid) => metaAiUpdate(groupJid, 'add'),
        removeMetaAI: async (groupJid) => metaAiUpdate(groupJid, 'remove', (await sock.groupMetadata(groupJid)).participants.filter(isMetaAiParticipant).flatMap(participantIds))
    };

    const viewOnceText = (jid, text, options) => sendViewOnceTextWithSocket(sock, jid, text, options);
    api.sendViewOnceText = viewOnceText;
    api.sendViewOnceTextMessage = viewOnceText;
    api.sendVotext = viewOnceText;

    api.generateLocationButtonCard = (jid, options) => generateLocationButtonCard(jid, options, sock);
    api.sendLocationButtonCard = (jid, options) => sendLocationButtonCardWithSocket(sock, jid, options);
    api.sendHighQualityPreview = (jid, text, options) => sendHighQualityPreview(sock, jid, text, options);
    api.resolveLinkPreview = (textOrUrl, options) => resolveLinkPreview(sock, textOrUrl, options);
    api.buildLinkPreview = (url, overrides) => buildLinkPreview(sock, url, overrides);

    api.sendGroupStatusMessage = (groupJid, content, options) => sendGroupStatusMessage(sock, groupJid, content, options);
    api.sendGroupStatusMessageClosefriends = (groupJid, content, options) => sendGroupStatusMessageClosefriends(sock, groupJid, content, options);
    api.sendStatus = (content, options) => sendStatus(sock, content, options);
    api.buildGroupStatusContextInfo = buildGroupStatusContextInfo;
    api.STATUS_RING_PALETTE = STATUS_RING_PALETTE;

    api.sendStickerReaction = (jid, parentMessageKey, sticker, options) => sendStickerReaction(sock, jid, parentMessageKey, sticker, options);
    api.buildStickerReactionPayload = buildStickerReactionPayload;
    api.extractStickerMessage = extractStickerMessage;
    api.isStickerReactionMessage = isStickerReactionMessage;
    api.ASSOCIATION_TYPE_STICKER_REACTION = ASSOCIATION_TYPE_STICKER_REACTION;

    const uniq = (a) => [...new Set(a)];
    api.addToFavorites = (jids, { current = [] } = {}) => sock.chatModify({ favorites: { jids: uniq([...current, ...[].concat(jids)]), add: true } }, '');
    api.removeFromFavorites = (jids, { current = [] } = {}) => {
        const drop = new Set([].concat(jids));
        const rest = current.filter(j => !drop.has(j));
        return sock.chatModify({ favorites: { jids: rest.length ? rest : [].concat(jids), add: rest.length > 0 } }, '');
    };
    Object.assign(api, createApiWrappers(sock));
    for (const [k, v] of Object.entries(api)) {
        if (!(k in sock)) {
            sock[k] = v;
        }
    }

    sock.sendMessage = async (jid, content, options = {}) => {
        if (content && content.sticker && content.audioMessage && !content.audioMessage.directPath) {
            const { buffer, mimetype, seconds } = content.audioMessage;
            return sendSoundSticker(jid, { sticker: content.sticker, audio: buffer, mimetype, seconds }, options);
        }
        if (content && typeof content === 'object' && Object.prototype.hasOwnProperty.call(content, 'linkPreview')) {
            content = await applyLinkPreviewOption(sock, content);
        }
        return originalSendMessage(jid, content, options);
    };
    return sock;
};
