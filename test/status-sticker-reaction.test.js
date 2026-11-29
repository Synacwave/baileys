import test from 'node:test';
import assert from 'node:assert/strict';
import {
    buildGroupStatusContextInfo,
    buildStatusAudienceMetadata,
    normaliseStatusColor,
    STATUS_RING_PALETTE,
    buildStickerReactionPayload,
    extractStickerMessage,
    isStickerReactionMessage,
    ASSOCIATION_TYPE_STICKER_REACTION
} from '../lib/index.js';

test('status ring colour normalisation', () => {
    assert.equal(normaliseStatusColor('purple'), 'purple');
    assert.equal(normaliseStatusColor('MAGENTA'), 'pink');
    assert.equal(normaliseStatusColor('nope'), null);
    assert.ok(STATUS_RING_PALETTE.purple);
});

test('status audience metadata defaults', () => {
    const meta = buildStatusAudienceMetadata({ ringName: 'Close Friends', ringEmoji: '💜', ringColor: 'purple' });
    assert.equal(meta.listName, 'Close Friends');
    assert.equal(meta.listEmoji, '💜');
    assert.equal(meta.ringColor, 'purple');
    assert.equal(meta.audienceType, 2);
});

test('group status contextInfo shape', () => {
    const ctx = buildGroupStatusContextInfo({
        ringName: 'Synacwave',
        ringEmoji: '🪼',
        ringColor: 'blue'
    });
    assert.equal(ctx.isGroupStatus, true);
    assert.equal(ctx.statusSourceType, 4);
    assert.ok(Array.isArray(ctx.statusAttributions));
    assert.equal(ctx.statusAudienceMetadata.listName, 'Synacwave');
    assert.equal(ctx.statusAudienceMetadata.ringColor, 'blue');
});

test('sticker reaction payload uses associationType 11', () => {
    const parentKey = { remoteJid: '120@g.us', fromMe: false, id: 'ABC123', participant: '1@s.whatsapp.net' };
    const sticker = { url: 'https://mmg.whatsapp.net/x', mimetype: 'image/webp', fileSha256: Buffer.from('a') };
    const payload = buildStickerReactionPayload(parentKey, sticker);
    assert.equal(payload.messageContextInfo.messageAssociation.associationType, ASSOCIATION_TYPE_STICKER_REACTION);
    assert.equal(payload.messageContextInfo.messageAssociation.parentMessageKey.id, 'ABC123');
    assert.ok(payload.stickerMessage);
});

test('extract and detect sticker reaction', () => {
    const sticker = { mimetype: 'image/webp', fileSha256: Buffer.from('abc') };
    const payload = buildStickerReactionPayload({ id: 'X', remoteJid: 'a@g.us', fromMe: false }, sticker);
    assert.ok(extractStickerMessage(payload));
    assert.equal(isStickerReactionMessage(payload), true);
});
