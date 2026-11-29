// Local tests: payload shapes handed to sendMessage, builders, encoding, and socket/export presence.
import test from 'node:test';
import assert from 'node:assert/strict';
import makeWASocket, { proto, createApiWrappers, buildSocialProfileMessage, buildSocialProfileSections, buildUnifiedSectionsMessage, buildLatexSubmessage, SOCIAL_PLATFORMS, generateWAMessageContent } from '../lib/index.js';

const recorder = () => {
    const calls = [];
    const sock = { user: { id: '1:1@s.whatsapp.net' }, sendMessage: async (jid, content, options) => { calls.push({ jid, content, options }); return { ok: true }; }, relayMessage: async () => {} };
    return { calls, api: createApiWrappers(sock), sock };
};
const roundTrip = (m) => proto.Message.decode(proto.Message.encode(proto.Message.fromObject(m)).finish());
const unified = (decoded) => JSON.parse(Buffer.from(decoded.botForwardedMessage.message.richResponseMessage.unifiedResponse.data).toString());

test('rich wrappers map onto sendMessage content', async () => {
    const { calls, api } = recorder();
    await api.sendTable('j', [['a', 'b'], [1, 2]], { title: 'T' });
    assert.deepEqual(calls[0].content, { title: 'T', table: [['a', 'b'], ['1', '2']] });
    await api.sendCodeBlock('j', 'x=1', { language: 'python' });
    assert.equal(calls[1].content.language, 'python');
    await api.sendMarkdownQuote('j', 'a\nb');
    assert.equal(calls[2].content.contentText, '> a\n> b');
    await api.sendRichLink('j', { text: 'see', url: 'https://example.com' });
    assert.equal(calls[3].content.links.length, 1);
    await api.sendRichMessage('j', { headerText: 'h', contentText: 'c', code: 'x', language: 'javascript' });
    assert.equal(calls[4].content.headerText, 'h');
});

test('interactive wrappers build the documented content', async () => {
    const { calls, api } = recorder();
    await api.sendCopyButton('j', 'Code', 'ABC', { label: 'Copy code' });
    assert.deepEqual(calls[0].content, { text: 'Code', nativeFlow: [{ copy: 'ABC', text: 'Copy code' }] });
    await api.sendList('j', { text: 'Pick', buttonText: 'Open', sections: [{ title: 's', rows: [{ id: '1', title: 'One' }] }] });
    assert.equal(calls[1].content.nativeFlow[0].sections.length, 1);
    await api.sendNativeFlow('j', { text: 't', buttons: [{ id: 'a', text: 'A' }] });
    assert.equal(calls[2].content.nativeFlow.length, 1);
    await api.sendQuoteCopy('j', 'l1\nl2');
    assert.equal(calls[3].content.nativeFlow[0].copy, 'l1\nl2');
    assert.equal(calls[3].content.text, '> l1\n> l2');
    await api.sendCarousel('j', [{ image: Buffer.alloc(1), caption: 'x' }], { text: 'hi' });
    assert.equal(calls[4].content.cards.length, 1);
});

test('album wrappers validate their input', async () => {
    const { calls, api } = recorder();
    await assert.rejects(() => api.sendAlbumMessage('j', [{ image: 'a' }]), /at least 2/);
    await assert.rejects(() => api.sendVideoGridMessage('j', [{ video: 'a' }, { image: 'b' }]), /video/);
    await api.sendAlbumMessage('j', [{ image: 'a' }, { video: 'b' }]);
    await api.sendVideoGridMessage('j', [{ video: 'a' }, { video: 'b' }]);
    assert.equal(calls.length, 2);
    assert.equal(calls[1].content.album.length, 2);
});

test('rich pipeline payloads (table, code) encode and decode', async () => {
    for (const content of [{ table: [['a', 'b'], ['1', '2']], title: 'T' }, { code: 'const a = 1', language: 'javascript', headerText: 'H' }]) {
        const m = await generateWAMessageContent(content, {});
        const back = roundTrip(m);
        assert.ok(back.botForwardedMessage.message.richResponseMessage.submessages.length > 0);
    }
});

test('social profile builders produce platform URLs and an entity item that survives encoding', () => {
    assert.deepEqual(Object.keys(SOCIAL_PLATFORMS).sort(), ['facebook', 'instagram', 'tiktok', 'x', 'youtube']);
    const sections = buildSocialProfileSections({ platform: 'tiktok', username: '@user', verified: true, fullName: 'User' });
    const entity = sections[2].view_model.primitives[0].inline_entities[0].metadata;
    assert.equal(entity.entity_url, 'https://www.tiktok.com/@user');
    assert.equal(entity.platform, 'TIKTOK');
    assert.equal(entity.is_verified, true);
    const decoded = roundTrip(buildSocialProfileMessage({ platform: 'instagram', username: 'someone', imageUrl: 'https://example.com/a.jpg' }));
    const json = unified(decoded);
    assert.equal(json.sections.length, 3);
    assert.equal(json.sections[0].view_model.primitives[0].entity_url, 'https://www.instagram.com/someone');
});

test('social profile validation', () => {
    assert.throws(() => buildSocialProfileSections({ platform: 'instagram' }), /username/);
    assert.throws(() => buildSocialProfileSections({ platform: 'mastodon', username: 'a' }), /url/);
    assert.doesNotThrow(() => buildSocialProfileSections({ platform: 'mastodon', username: 'a', url: 'https://m.example/@a' }));
});

test('unified sections message round-trips and needs sections', () => {
    assert.throws(() => buildUnifiedSectionsMessage({ sections: [] }), /sections/);
    const m = buildUnifiedSectionsMessage({ sections: [{ view_model: { primitive: { text: 'hi', __typename: 'GenAIMarkdownTextUXPrimitive' }, __typename: 'GenAISingleLayoutViewModel' } }], responseId: 'R1' });
    const json = unified(roundTrip(m));
    assert.equal(json.response_id, 'R1');
});

test('latex submessage validation', () => {
    assert.throws(() => buildLatexSubmessage('x', []), /non-empty/);
    assert.throws(() => buildLatexSubmessage('x', [{}]), /latexExpression/);
    assert.equal(buildLatexSubmessage('x', [{ latexExpression: 'a^2', url: 'https://example.com/a.png' }]).latexMetadata.expressions.length, 1);
});

test('quoted option reaches contextInfo of social cards', async () => {
    const { sock, api } = recorder();
    let relayed;
    sock.relayMessage = async (jid, message) => { relayed = message; };
    const quoted = { key: { remoteJid: 'j@s.whatsapp.net', id: 'Q', fromMe: false }, message: { conversation: 'hey' } };
    await api.sendInstagramProfile('j@s.whatsapp.net', { username: 'u' }, { quoted });
    const rich = relayed.botForwardedMessage.message.richResponseMessage;
    assert.equal(rich.contextInfo.stanzaId, 'Q');
});

test('socket exposes every documented wrapper', () => {
    const sock = makeWASocket({ logger: { level: 'silent', child() { return this; }, info() {}, debug() {}, warn() {}, error() {}, trace() {} } });
    const names = ['sendUnifiedResponse', 'sendRichMessage', 'sendRichAIResponse', 'sendRichText', 'sendMarkdownQuote', 'sendRichTextCopy', 'sendQuoteCopy', 'sendCopyButton', 'sendRichImage', 'sendRichLink', 'sendTable', 'sendList', 'sendCodeBlock', 'sendLatex', 'sendButtons', 'sendNativeFlow', 'sendCarousel', 'sendAlbumMessage', 'sendVideoGridMessage', 'sendSocialProfile', 'sendInstagramProfile', 'sendFacebookProfile', 'sendTikTokProfile', 'sendYouTubeProfile', 'sendXProfile', 'sendViewOnceText', 'addToFavorites', 'removeFromFavorites', 'sendSoundSticker', 'sendPremiumSticker', 'setChatTheme'];
    for (const n of names) assert.equal(typeof sock[n], 'function', n);
    sock.end?.(undefined);
});

test('favorites patch uses the favoritesAction sync action', async () => {
    const { chatModificationToAppPatch } = await import('../lib/index.js');
    const add = chatModificationToAppPatch({ favorites: { jids: ['a@s.whatsapp.net', 'b@s.whatsapp.net'], add: true } }, '');
    assert.deepEqual(add.index, ['favorites']);
    assert.deepEqual(add.syncAction.favoritesAction.favorites.map(f => f.id), ['a@s.whatsapp.net', 'b@s.whatsapp.net']);
    const enc = proto.SyncActionValue.encode(proto.SyncActionValue.fromObject(add.syncAction)).finish();
    assert.equal(proto.SyncActionValue.decode(enc).favoritesAction.favorites.length, 2);
    const removed = chatModificationToAppPatch({ favorites: { jids: ['a@s.whatsapp.net'], add: false } }, '');
    assert.notEqual(removed.operation, add.operation);
});
