const ASSOCIATION_TYPE_STICKER_REACTION = 11;

function asBuffer(value) {
    if (Buffer.isBuffer(value)) return value;
    if (value instanceof Uint8Array) return Buffer.from(value);
    if (value && value.type === 'Buffer' && Array.isArray(value.data)) return Buffer.from(value.data);
    return null;
}

export function reviveBuffers(value) {
    if (Buffer.isBuffer(value) || value instanceof Uint8Array) return value;
    if (!value || typeof value !== 'object') return value;
    if (value.type === 'Buffer' && Array.isArray(value.data)) return Buffer.from(value.data);
    if (Array.isArray(value)) return value.map(reviveBuffers);
    const out = {};
    for (const key of Object.keys(value)) out[key] = reviveBuffers(value[key]);
    return out;
}

export function extractStickerMessage(source) {
    if (!source) return null;
    const message = source.message || source;
    return (
        message.stickerMessage ||
        message.lottieStickerMessage ||
        source.stickerMessage ||
        source.lottieStickerMessage ||
        (source.mtype === 'stickerMessage' || source.mtype === 'lottieStickerMessage' ? source : null)
    );
}

export function buildStickerReactionPayload(parentMessageKey, stickerMessage) {
    if (!parentMessageKey || typeof parentMessageKey !== 'object' || !parentMessageKey.id) {
        throw new TypeError('parentMessageKey with an id is required');
    }
    if (!stickerMessage || typeof stickerMessage !== 'object') {
        throw new TypeError('stickerMessage is required');
    }
    const sticker = reviveBuffers(stickerMessage);
    const isLottie = sticker.isLottie === true || sticker.mimetype === 'application/was';
    const payload = {
        messageContextInfo: {
            messageAssociation: {
                associationType: ASSOCIATION_TYPE_STICKER_REACTION,
                parentMessageKey: {
                    remoteJid: parentMessageKey.remoteJid,
                    fromMe: !!parentMessageKey.fromMe,
                    id: parentMessageKey.id,
                    ...(parentMessageKey.participant ? { participant: parentMessageKey.participant } : {}),
                    ...(parentMessageKey.participantPn ? { participantPn: parentMessageKey.participantPn } : {}),
                    ...(parentMessageKey.participantAlt ? { participantAlt: parentMessageKey.participantAlt } : {})
                }
            }
        }
    };
    if (isLottie) {
        payload.lottieStickerMessage = { ...sticker };
    } else {
        payload.stickerMessage = { ...sticker };
    }
    return payload;
}

export async function sendStickerReaction(sock, jid, parentMessageKey, sticker, options = {}) {
    if (!sock || typeof sock.relayMessage !== 'function') {
        throw new TypeError('socket must support relayMessage');
    }
    if (!jid) throw new TypeError('destination jid is required');
    const stickerMessage = extractStickerMessage(sticker) || sticker;
    const payload = buildStickerReactionPayload(parentMessageKey, stickerMessage);
    const count = Math.max(1, Math.min(Number(options.count) || 1, 10));
    const delayMs = Number(options.delayMs) || 250;
    const results = [];
    for (let i = 0; i < count; i += 1) {
        const id = await sock.relayMessage(jid, payload, {
            messageId: options.messageId,
            ...(options.additionalAttributes ? { additionalAttributes: options.additionalAttributes } : {})
        });
        results.push(id);
        if (i + 1 < count && delayMs > 0) {
            await new Promise(r => setTimeout(r, delayMs));
        }
    }
    return count === 1 ? results[0] : results;
}

export function isStickerReactionMessage(message, referenceSticker) {
    const sticker = extractStickerMessage(message);
    if (!sticker) return false;
    const association = message?.messageContextInfo?.messageAssociation
        || message?.message?.messageContextInfo?.messageAssociation;
    if (association && association.associationType === ASSOCIATION_TYPE_STICKER_REACTION) return true;
    if (!referenceSticker) return false;
    const ref = extractStickerMessage(referenceSticker) || referenceSticker;
    if (ref.fileSha256 && (sticker.fileSha256 === ref.fileSha256 || asBuffer(sticker.fileSha256)?.equals(asBuffer(ref.fileSha256) || Buffer.alloc(0)))) {
        return true;
    }
    if (ref.fileEncSha256 && (sticker.fileEncSha256 === ref.fileEncSha256 || asBuffer(sticker.fileEncSha256)?.equals(asBuffer(ref.fileEncSha256) || Buffer.alloc(0)))) {
        return true;
    }
    return sticker.mimetype === 'application/was' && sticker.isLottie === true;
}

export { ASSOCIATION_TYPE_STICKER_REACTION };
