import { randomUUID } from 'crypto';
import { Boom } from '@hapi/boom';
import { proto } from '../../WAProto/index.js';
import { RichSubMessageType } from '../Types/RichType.js';
import { wrapToBotForwardedMessage } from './rich-message-utils.js';
import { generateWAMessageFromContent, getContentType, normalizeMessageContent } from './messages.js';
import { jidNormalizedUser } from '../WABinary/index.js';

const need = (cond, message) => {
    if (!cond) {
        throw new Boom(message, { statusCode: 400 });
    }
};
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

export const SOCIAL_PLATFORMS = Object.freeze({
    instagram: { host: 'www.instagram.com', prefix: '', entityType: 'IG_PROFILE' },
    facebook: { host: 'www.facebook.com', prefix: '', entityType: 'FACEBOOK_PROFILE' },
    tiktok: { host: 'www.tiktok.com', prefix: '@', entityType: 'TIKTOK_PROFILE' },
    youtube: { host: 'www.youtube.com', prefix: '@', entityType: 'YOUTUBE_PROFILE' },
    x: { host: 'x.com', prefix: '', entityType: 'X_PROFILE' }
});

export const buildSocialProfileSections = (options = {}) => {
    const { platform = 'instagram', username, fullName, imageUrl, url, verified = false, title, subtitle = '', resultText = 'View profile', entityType } = options;
    need(typeof username === 'string' && username.trim(), 'social profile needs a username');
    const key = String(platform).toLowerCase();
    const known = SOCIAL_PLATFORMS[key];
    const name = username.replace(/^@/, '').trim();
    const profileUrl = url || (known ? `https://${known.host}/${known.prefix}${encodeURIComponent(name)}` : undefined);
    need(profileUrl, `unknown platform "${platform}": pass options.url`);
    const upper = key.toUpperCase();
    const image = imageUrl ? { url: imageUrl, mime_type: 'image/jpeg' } : undefined;
    const entityKey = 'social_entity_1';
    return [
        {
            view_model: {
                primitives: [{
                        title: title ?? fullName ?? name,
                        subtitle,
                        ...(image ? { image } : {}),
                        entity_id: name,
                        entity_url: profileUrl,
                        entity_type: 'WEBSITE',
                        action_type: 'OPEN_URL',
                        is_verified: !!verified,
                        __typename: 'GenAICompactEntityPrimitive'
                    }],
                __typename: 'GenAIActionRowLayoutViewModel'
            }
        },
        {
            view_model: {
                primitives: [{ type: 'HORIZONTAL_LINE', __typename: 'GenAIDividerPrimitive' }],
                __typename: 'GenAIVStackLayoutViewModel'
            }
        },
        {
            view_model: {
                primitives: [{
                        text: `{{${entityKey}}}${resultText}{{/${entityKey}}}`,
                        inline_entities: [{
                                key: entityKey,
                                metadata: {
                                    __typename: 'GenAISocialEntityItem',
                                    entity_id: name,
                                    entity_name: name,
                                    entity_full_name: fullName ?? name,
                                    entity_picture_url: imageUrl ?? '',
                                    entity_url: profileUrl,
                                    entity_type: entityType ?? known?.entityType ?? `${upper}_PROFILE`,
                                    platform: upper,
                                    is_verified: !!verified
                                }
                            }],
                        __typename: 'GenAIMarkdownTextUXPrimitive'
                    }],
                __typename: 'GenAIActionRowLayoutViewModel'
            }
        }
    ];
};

export const buildUnifiedSectionsMessage = ({ sections, submessages = [], responseId = randomUUID(), contextInfo } = {}) => {
    need(Array.isArray(sections) && sections.length > 0, 'unified response needs a non-empty `sections` array');
    const richResponseMessage = proto.AIRichResponseMessage.create({
        submessages,
        messageType: proto.AIRichResponseMessageType.AI_RICH_RESPONSE_TYPE_STANDARD,
        unifiedResponse: { data: Buffer.from(JSON.stringify({ response_id: responseId, sections })) },
        contextInfo: contextInfo ?? {
            isForwarded: true,
            forwardingScore: 1,
            forwardedAiBotMessageInfo: { botJid: '867051314767696@bot' },
            forwardOrigin: 4
        }
    });
    const message = wrapToBotForwardedMessage(richResponseMessage);
    message.messageContextInfo.botMetadata.botResponseId = responseId;
    return message;
};

export const buildSocialProfileMessage = (options = {}) => buildUnifiedSectionsMessage({ sections: buildSocialProfileSections(options), responseId: options.responseId });

export const buildLatexSubmessage = (text, expressions) => {
    need(Array.isArray(expressions) && expressions.length, 'latex needs a non-empty expressions array');
    for (const e of expressions) {
        need(isObj(e) && typeof e.latexExpression === 'string', 'each latex expression needs `latexExpression`');
    }
    return { messageType: RichSubMessageType.LATEX, latexMetadata: { text, expressions } };
};

const applyQuote = (contextInfo, quoted, userJid) => {
    if (!quoted?.key || !quoted.message) {
        return contextInfo;
    }
    const participant = quoted.key.fromMe ? userJid : quoted.participant || quoted.key.participant || quoted.key.remoteJid;
    let quotedMsg = normalizeMessageContent(quoted.message);
    const type = getContentType(quotedMsg);
    quotedMsg = proto.Message.create({ [type]: quotedMsg[type] });
    if (isObj(quotedMsg[type]) && 'contextInfo' in quotedMsg[type]) {
        delete quotedMsg[type].contextInfo;
    }
    return { ...contextInfo, participant: jidNormalizedUser(participant), stanzaId: quoted.key.id, quotedMessage: quotedMsg };
};

export const createApiWrappers = (sock) => {
    const send = (jid, content, options) => sock.sendMessage(jid, content, options);

    
    const relayBuilt = async (jid, message, options = {}) => {
        const rich = message.botForwardedMessage?.message?.richResponseMessage;
        if (rich && options.quoted) {
            rich.contextInfo = applyQuote(rich.contextInfo, options.quoted, sock.user?.id);
        }
        const full = generateWAMessageFromContent(jid, message, { userJid: sock.user?.id, messageId: options.messageId, ephemeralExpiration: options.ephemeralExpiration });
        await sock.relayMessage(jid, full.message, { messageId: full.key.id, ...(options.relayOptions || {}) });
        return full;
    };

    const rich = (jid, content, options) => send(jid, content, options);

    const api = {
        
        
        sendUnifiedResponse: (jid, content = {}, options = {}) => {
            need(isObj(content), 'sendUnifiedResponse needs an options object');
            if (content.sections) {
                return relayBuilt(jid, buildUnifiedSectionsMessage(content), options);
            }
            return rich(jid, content, options);
        },
        sendRichAIResponse: (jid, richResponse, options = {}) => {
            const content = Array.isArray(richResponse) ? { richResponse } : richResponse;
            need(isObj(content) && Array.isArray(content.richResponse) && content.richResponse.length, 'sendRichAIResponse needs a non-empty richResponse array');
            return rich(jid, content, options);
        },
        sendRichText: (jid, text, extra = {}, options = {}) => {
            need(typeof text === 'string' && text, 'sendRichText needs text');
            return rich(jid, { ...extra, contentText: text }, options);
        },
        
        sendMarkdownQuote: (jid, text, extra = {}, options = {}) => {
            need(typeof text === 'string' && text, 'sendMarkdownQuote needs text');
            return rich(jid, { ...extra, contentText: text.split('\n').map(l => `> ${l}`).join('\n') }, options);
        },
        sendRichImage: (jid, imageUrl, extra = {}, options = {}) => {
            need(typeof imageUrl === 'string' && /^https?:\/\//i.test(imageUrl), 'sendRichImage needs an http(s) image URL');
            const { text, ...rest } = extra;
            return rich(jid, { ...rest, inlineImage: imageUrl, imageText: text ?? rest.imageText }, options);
        },
        
        sendRichLink: (jid, link, options = {}) => {
            const links = Array.isArray(link) ? link : [link];
            for (const l of links) {
                need(isObj(l) && l.text && l.url, 'sendRichLink needs { text, url }');
            }
            return rich(jid, { links }, options);
        },
        
        sendTable: (jid, rows, extra = {}, options = {}) => {
            need(Array.isArray(rows) && rows.length && rows.every(r => Array.isArray(r)), 'sendTable needs rows: string[][]');
            return rich(jid, { ...extra, table: rows.map(r => r.map(String)) }, options);
        },
        sendCodeBlock: (jid, code, extra = {}, options = {}) => {
            need(typeof code === 'string' && code, 'sendCodeBlock needs code');
            return rich(jid, { ...extra, code, language: extra.language ?? 'javascript' }, options);
        },
        
        sendLatex: (jid, text, expressions, options = {}) => rich(jid, { richResponse: [buildLatexSubmessage(text, expressions)] }, options),

        
        
        sendButtons: (jid, text, buttons, extra = {}, options = {}) => {
            need(typeof text === 'string' && Array.isArray(buttons) && buttons.length, 'sendButtons needs text and buttons');
            return send(jid, { ...extra, text, buttons }, options);
        },
        
        sendNativeFlow: (jid, content = {}, options = {}) => {
            const { buttons, ...rest } = content;
            need(Array.isArray(buttons) && buttons.length, 'sendNativeFlow needs a buttons array');
            return send(jid, { ...rest, nativeFlow: buttons }, options);
        },
        
        sendCopyButton: (jid, text, copy, extra = {}, options = {}) => {
            need(typeof text === 'string' && typeof copy === 'string' && copy, 'sendCopyButton needs text and the text to copy');
            const { label, ...rest } = extra;
            return send(jid, { ...rest, text, nativeFlow: [{ copy, text: label ?? '📋 Copy' }] }, options);
        },
        
        sendRichTextCopy: (jid, text, extra = {}, options = {}) => api.sendCopyButton(jid, text, extra.copy ?? text, extra, options),
        
        sendQuoteCopy: (jid, text, extra = {}, options = {}) => api.sendCopyButton(jid, text.split('\n').map(l => `> ${l}`).join('\n'), extra.copy ?? text, extra, options),
        
        sendList: (jid, list = {}, options = {}) => {
            const { buttonText = 'Select', sections, ...rest } = list;
            need(Array.isArray(sections) && sections.length, 'sendList needs sections');
            return send(jid, { ...rest, nativeFlow: [{ text: buttonText, sections }] }, options);
        },
        
        sendCarousel: (jid, cards, extra = {}, options = {}) => {
            need(Array.isArray(cards) && cards.length, 'sendCarousel needs a non-empty cards array');
            return send(jid, { ...extra, cards }, options);
        },

        
        
        sendAlbumMessage: (jid, items, options = {}) => {
            need(Array.isArray(items) && items.length >= 2, 'sendAlbumMessage needs at least 2 media items');
            need(items.every(i => isObj(i) && (i.image || i.video)), 'album items must each have `image` or `video`');
            return send(jid, { album: items }, options);
        },
        
        sendVideoGridMessage: (jid, videos, options = {}) => {
            need(Array.isArray(videos) && videos.length >= 2, 'sendVideoGridMessage needs at least 2 videos');
            need(videos.every(v => isObj(v) && v.video), 'sendVideoGridMessage items must each have `video`');
            return send(jid, { album: videos }, options);
        },

        
        sendSocialProfile: (jid, profile = {}, options = {}) => relayBuilt(jid, buildSocialProfileMessage(profile), options)
    };
    for (const platform of Object.keys(SOCIAL_PLATFORMS)) {
        const name = { instagram: 'sendInstagramProfile', facebook: 'sendFacebookProfile', tiktok: 'sendTikTokProfile', youtube: 'sendYouTubeProfile', x: 'sendXProfile' }[platform];
        api[name] = (jid, profile = {}, options = {}) => api.sendSocialProfile(jid, { ...profile, platform }, options);
    }
    api.sendRichMessage = api.sendUnifiedResponse;
    return api;
};
