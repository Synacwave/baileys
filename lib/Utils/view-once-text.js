import { deflateSync } from 'zlib';
import { Boom } from '@hapi/boom';
import { proto } from '../../WAProto/index.js';
import { generateMessageIDV2 } from './generics.js';
import { generateWAMessage, generateWAMessageFromContent } from './messages.js';

export const VIEW_ONCE_TEXT_STRATEGIES = Object.freeze([
    'inline',
    'lia',
    'viewOnceMessage',
    'viewOnceMessageV2',
    'image'
]);

const TEXT_STRATEGIES = VIEW_ONCE_TEXT_STRATEGIES.filter(s => s !== 'image');

const crcTable = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) {
            c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        }
        t[n] = c >>> 0;
    }
    return t;
})();
const crc32 = (buf) => {
    let c = 0xffffffff;
    for (const b of buf) {
        c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
};
const pngChunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([len, body, crc]);
};

export const makeOnePixelPng = (rgb = [0, 0, 0]) => {
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(1, 0);
    ihdr.writeUInt32BE(1, 4);
    ihdr[8] = 8;
    ihdr[9] = 2;
    const raw = Buffer.from([0, rgb[0], rgb[1], rgb[2]]);
    return Buffer.concat([
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        pngChunk('IHDR', ihdr),
        pngChunk('IDAT', deflateSync(raw)),
        pngChunk('IEND', Buffer.alloc(0))
    ]);
};

export const buildViewOnceTextMessage = (strategy, text) => {
    const ext = () => ({ text, viewOnce: true });
    switch (strategy) {
        case 'inline':
            return { extendedTextMessage: ext() };
        case 'viewOnceMessage':
            return { viewOnceMessage: { message: { extendedTextMessage: ext() } } };
        case 'viewOnceMessageV2':
            return { viewOnceMessageV2: { message: { extendedTextMessage: ext() } } };
        default:
            throw new Boom(`No static payload for strategy "${strategy}"`, { statusCode: 400 });
    }
};

const roundTrip = (message) => {
    const bytes = Buffer.from(proto.Message.encode(proto.Message.fromObject(message)).finish());
    return { bytes, decoded: proto.Message.decode(bytes) };
};

export const verifyViewOnceTextWire = (message, strategy, text) => {
    const { bytes, decoded } = roundTrip(message);
    let inner;
    let wrapper = null;
    switch (strategy) {
        case 'inline':
            inner = decoded.extendedTextMessage;
            if (!inner?.viewOnce) {
                throw new Boom('ExtendedTextMessage.viewOnce did not survive encoding', { statusCode: 500 });
            }
            break;
        case 'lia':
        case 'viewOnceMessage':
            wrapper = 'viewOnceMessage';
            inner = decoded.viewOnceMessage?.message?.extendedTextMessage;
            break;
        case 'viewOnceMessageV2':
            wrapper = 'viewOnceMessageV2';
            inner = decoded.viewOnceMessageV2?.message?.extendedTextMessage;
            break;
        case 'image': {
            const w = decoded.viewOnceMessage || decoded.viewOnceMessageV2 || decoded.viewOnceMessageV2Extension;
            inner = (w?.message ?? decoded).imageMessage;
            if (!inner) {
                throw new Boom('image fallback lost its imageMessage', { statusCode: 500 });
            }
            if (!w && !inner.viewOnce) {
                throw new Boom('image fallback is not marked view-once', { statusCode: 500 });
            }
            return { bytes, decoded, flagOnWire: true };
        }
        default:
            throw new Boom(`Unknown view-once text strategy "${strategy}"`, { statusCode: 400 });
    }
    if (!inner) {
        throw new Boom(`Strategy "${strategy}" lost its extendedTextMessage during encoding`, { statusCode: 500 });
    }
    if (text != null && inner.text !== text) {
        throw new Boom(`Strategy "${strategy}" changed the text during encoding`, { statusCode: 500 });
    }
    if (strategy !== 'lia' && strategy !== 'inline' && !inner.viewOnce) {
        throw new Boom(`Strategy "${strategy}" lost the inner viewOnce flag`, { statusCode: 500 });
    }
    return { bytes, decoded, flagOnWire: !!inner.viewOnce || !!wrapper };
};

export const probeViewOnceTextSupport = () => {
    const report = {};
    for (const strategy of TEXT_STRATEGIES) {
        try {
            if (strategy === 'lia') {

                verifyViewOnceTextWire({ viewOnceMessage: { message: { extendedTextMessage: { text: 'probe' } } } }, 'lia', 'probe');
            }
            else {
                verifyViewOnceTextWire(buildViewOnceTextMessage(strategy, 'probe'), strategy, 'probe');
            }
            report[strategy] = { encodes: true };
        }
        catch (error) {
            report[strategy] = { encodes: false, error: error.message };
        }
    }
    return report;
};

const normalizeStrategies = (options) => {
    const { strategy = 'auto', strategies, imageFallback = true } = options;
    let list;
    if (Array.isArray(strategies) && strategies.length) {
        list = strategies;
    }
    else if (strategy === 'auto') {
        list = TEXT_STRATEGIES.slice();
    }
    else {
        list = [strategy];
    }
    for (const s of list) {
        if (!VIEW_ONCE_TEXT_STRATEGIES.includes(s)) {
            throw new Boom(`Unknown view-once text strategy "${s}"`, { statusCode: 400 });
        }
    }

    if (imageFallback && !list.includes('image') && strategy === 'auto' && !(Array.isArray(strategies) && strategies.length)) {
        list.push('image');
    }
    return list;
};

export const generateViewOnceTextMessage = async (sock, jid, text, strategy, options = {}) => {
    const base = {
        userJid: sock?.user?.id,
        quoted: options.quoted,
        messageId: options.messageId,
        ephemeralExpiration: options.ephemeralExpiration,
        timestamp: options.timestamp
    };
    if (strategy === 'lia') {

        return generateWAMessage(jid, { text, viewOnce: true, linkPreview: false }, { ...base, logger: sock?.logger, upload: sock?.waUploadToServer });
    }
    if (strategy === 'image') {
        const image = options.imageFallbackImage ?? makeOnePixelPng();
        return generateWAMessage(jid, { image, caption: text, mimetype: options.imageFallbackMimetype ?? 'image/png', viewOnce: true }, { ...base, logger: sock?.logger, upload: sock?.waUploadToServer, mediaUploadTimeoutMs: options.mediaUploadTimeoutMs });
    }
    return generateWAMessageFromContent(jid, buildViewOnceTextMessage(strategy, text), base);
};

export const sendViewOnceTextWithSocket = async (sock, jid, text, options = {}) => {
    if (typeof text !== 'string' || !text.length) {
        throw new Boom('sendViewOnceText needs a non-empty text string', { statusCode: 400 });
    }
    const strategies = normalizeStrategies(options);
    const messageId = options.messageId || generateMessageIDV2(sock.user?.id);
    const attempts = [];
    for (const strategy of strategies) {
        try {
            const full = await generateViewOnceTextMessage(sock, jid, text, strategy, { ...options, messageId });
            if (options.verify !== false) {
                verifyViewOnceTextWire(full.message, strategy, strategy === 'image' ? undefined : text);
            }
            await sock.relayMessage(jid, full.message, { messageId: full.key.id, ...(options.relayOptions || {}) });
            attempts.push({ strategy, ok: true });
            options.onAttempt?.(attempts[attempts.length - 1]);
            Object.defineProperty(full, 'viewOnceTextStrategy', { value: strategy, enumerable: false });
            Object.defineProperty(full, 'viewOnceTextAttempts', { value: attempts, enumerable: false });
            return full;
        }
        catch (error) {
            attempts.push({ strategy, ok: false, error: error?.message ?? String(error) });
            options.onAttempt?.(attempts[attempts.length - 1]);
        }
    }
    throw new Boom('No view-once text strategy could be built and relayed', { statusCode: 500, data: { attempts } });
};
