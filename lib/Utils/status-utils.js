import { jidNormalizedUser } from '../WABinary/index.js';
import { generateMessageIDV2 } from './generics.js';
import { generateWAMessageFromContent, prepareWAMessageMedia } from './messages.js';

export const STATUS_RING_PALETTE = {
    red: '#E53935',
    pink: '#E91E8C',
    blue: '#2196F3',
    yellow: '#F4C20D',
    purple: '#9C27B0',
    green: '#43A047',
    orange: '#FB8C00',
    cyan: '#00ACC1'
};

const STATUS_COLOR_ALIASES = {
    magenta: 'pink',
    violet: 'purple',
    gold: 'yellow'
};

const DEFAULT_RING_NAME = 'Synacwave';
const DEFAULT_RING_EMOJI = '🪼';
const DEFAULT_RING_COLOR = 'purple';

export function normaliseStatusColor(value) {
    const key = String(value || '').trim().toLowerCase();
    if (!key) return null;
    if (STATUS_RING_PALETTE[key]) return key;
    if (STATUS_COLOR_ALIASES[key]) return STATUS_COLOR_ALIASES[key];
    return null;
}

export function buildStatusAudienceMetadata(options = {}) {
    const ringColor = normaliseStatusColor(options.ringColor) || DEFAULT_RING_COLOR;
    return {
        audienceType: options.audienceType ?? 2,
        listName: options.ringName || options.listName || DEFAULT_RING_NAME,
        listEmoji: options.ringEmoji || options.listEmoji || DEFAULT_RING_EMOJI,
        ringColor,
        ringColorHex: STATUS_RING_PALETTE[ringColor] || STATUS_RING_PALETTE[DEFAULT_RING_COLOR]
    };
}

export function buildGroupStatusContextInfo(options = {}) {
    const audience = buildStatusAudienceMetadata(options);
    const ctx = {
        isGroupStatus: true,
        statusSourceType: options.statusSourceType ?? 4,
        pairedMediaType: options.pairedMediaType ?? 0,
        statusAttributions: options.statusAttributions || [{ type: 6 }],
        statusAudienceMetadata: audience
    };
    if (options.forwardedNewsletterMessageInfo) {
        ctx.isForwarded = true;
        ctx.forwardingScore = options.forwardingScore ?? 999;
        ctx.forwardedNewsletterMessageInfo = options.forwardedNewsletterMessageInfo;
    }
    if (options.mentionedJid) ctx.mentionedJid = options.mentionedJid;
    if (options.quotedMessage) ctx.quotedMessage = options.quotedMessage;
    return ctx;
}

export function mergeStatusContextInfo(existing, options = {}) {
    const base = existing && typeof existing === 'object' ? { ...existing } : {};
    const built = buildGroupStatusContextInfo(options);
    return {
        ...base,
        ...built,
        ...(base.externalAdReply ? { externalAdReply: base.externalAdReply } : {}),
        ...(base.quotedMessage ? { quotedMessage: base.quotedMessage } : {}),
        ...(base.mentionedJid ? { mentionedJid: base.mentionedJid } : {})
    };
}

function parseArgb(value, fallback = 0xff23313a) {
    if (typeof value === 'number' && Number.isFinite(value)) return value >>> 0;
    if (typeof value === 'string') {
        const hex = value.replace(/^#/, '');
        if (/^[0-9a-fA-F]{6}$/.test(hex)) return (0xff000000 | parseInt(hex, 16)) >>> 0;
        if (/^[0-9a-fA-F]{8}$/.test(hex)) return parseInt(hex, 16) >>> 0;
    }
    return fallback >>> 0;
}

export async function buildGroupStatusMessage(sock, groupJid, content = {}, options = {}) {
    if (!groupJid || !String(groupJid).endsWith('@g.us')) {
        throw new TypeError('groupJid must be a group JID ending with @g.us');
    }
    const senderJid = jidNormalizedUser(sock.user?.id);
    const contextInfo = mergeStatusContextInfo(content.contextInfo, options);
    const backgroundArgb = parseArgb(content.backgroundColor || content.backgroundArgb || options.backgroundColor);
    const font = content.font ?? options.font ?? 1;

    let inner;
    if (content.image || content.video || content.audio || content.sticker) {
        const upload = sock.waUploadToServer;
        let mediaInput = {};
        let key = 'imageMessage';
        if (content.image) {
            mediaInput = { image: content.image, caption: content.caption };
            key = 'imageMessage';
        } else if (content.video) {
            mediaInput = { video: content.video, caption: content.caption };
            key = 'videoMessage';
        } else if (content.audio) {
            mediaInput = {
                audio: content.audio,
                mimetype: content.mimetype || 'audio/ogg; codecs=opus',
                ptt: content.ptt !== false
            };
            key = 'audioMessage';
        } else if (content.sticker) {
            mediaInput = { sticker: content.sticker };
            key = 'stickerMessage';
        }
        const prepared = await prepareWAMessageMedia(mediaInput, {
            upload,
            logger: sock.logger,
            mediaUploadTimeoutMs: options.mediaUploadTimeoutMs
        });
        const mediaMsg = prepared[key];
        if (mediaMsg) {
            mediaMsg.contextInfo = contextInfo;
            if (key === 'audioMessage') mediaMsg.backgroundArgb = backgroundArgb;
        }
        inner = prepared;
    } else {
        const text = content.text || content.caption || '';
        if (!text) throw new TypeError('Group status needs text or media content');
        inner = {
            extendedTextMessage: {
                text,
                font,
                backgroundArgb,
                contextInfo
            }
        };
    }

    const messageContent = { groupStatusMessageV2: { message: inner } };
    const generated = generateWAMessageFromContent(groupJid, messageContent, {
        userJid: senderJid,
        messageId: options.messageId || generateMessageIDV2(sock.user?.id)
    });
    return generated;
}

export async function sendGroupStatusMessage(sock, groupJid, content = {}, options = {}) {
    const generated = await buildGroupStatusMessage(sock, groupJid, content, options);
    await sock.relayMessage(groupJid, generated.message, { messageId: generated.key.id });
    return generated;
}

export async function sendGroupStatusMessageClosefriends(sock, groupJid, content = {}, options = {}) {
    return sendGroupStatusMessage(sock, groupJid, content, {
        ...options,
        ringName: options.ringName || 'Close Friends',
        ringEmoji: options.ringEmoji || '💜',
        ringColor: options.ringColor || 'purple',
        audienceType: options.audienceType ?? 2
    });
}

export async function sendStatus(sock, content = {}, options = {}) {
    const statusJidList = options.statusJidList || content.statusJidList;
    if (!Array.isArray(statusJidList) || statusJidList.length === 0) {
        throw new TypeError('sendStatus requires options.statusJidList (array of contact JIDs)');
    }
    const payload = { ...content };
    delete payload.statusJidList;
    return sock.sendMessage('status@broadcast', payload, {
        ...options,
        statusJidList,
        backgroundColor: options.backgroundColor || content.backgroundColor,
        font: options.font ?? content.font
    });
}
