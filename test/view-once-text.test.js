// Local encoding and control-flow tests only. They do not prove that a WhatsApp client renders text-only view-once messages.
import test from 'node:test';
import assert from 'node:assert/strict';
import { inflateSync } from 'node:zlib';
import makeWASocket, { proto, VIEW_ONCE_TEXT_STRATEGIES, buildViewOnceTextMessage, verifyViewOnceTextWire, probeViewOnceTextSupport, generateViewOnceTextMessage, sendViewOnceTextWithSocket, makeOnePixelPng, isViewOnce } from '../lib/index.js';

const JID = '123@s.whatsapp.net';
const fakeSock = (failFirst = 0) => {
    const relayed = [];
    let fails = failFirst;
    return {
        relayed,
        user: { id: '999:1@s.whatsapp.net' },
        logger: undefined,
        waUploadToServer: async () => ({ mediaUrl: 'https://mmg.whatsapp.net/x', directPath: '/x' }),
        relayMessage: async (jid, message, opts) => {
            if (fails-- > 0) throw new Error('relay refused');
            relayed.push({ jid, message, opts });
            return opts.messageId;
        }
    };
};

test('strategy order is the documented one', () => {
    assert.deepEqual([...VIEW_ONCE_TEXT_STRATEGIES], ['inline', 'lia', 'viewOnceMessage', 'viewOnceMessageV2', 'image']);
});

test('every text payload survives encode/decode with the flag where expected', () => {
    for (const s of ['inline', 'viewOnceMessage', 'viewOnceMessageV2']) {
        const { decoded, flagOnWire } = verifyViewOnceTextWire(buildViewOnceTextMessage(s, 'secret'), s, 'secret');
        assert.equal(flagOnWire, true, s);
        const inner = decoded.extendedTextMessage ?? decoded.viewOnceMessage?.message.extendedTextMessage ?? decoded.viewOnceMessageV2?.message.extendedTextMessage;
        assert.equal(inner.text, 'secret');
        assert.equal(inner.viewOnce, true);
    }
    assert.equal(proto.Message.decode(proto.Message.encode(proto.Message.fromObject(buildViewOnceTextMessage('inline', 'x'))).finish()).extendedTextMessage.viewOnce, true);
});

test('verification rejects a payload whose flag is missing', () => {
    assert.throws(() => verifyViewOnceTextWire({ extendedTextMessage: { text: 'x' } }, 'inline', 'x'), /viewOnce/);
    assert.throws(() => verifyViewOnceTextWire({ viewOnceMessage: { message: { extendedTextMessage: { text: 'x' } } } }, 'viewOnceMessage', 'x'), /inner viewOnce/);
    assert.throws(() => verifyViewOnceTextWire(buildViewOnceTextMessage('inline', 'a'), 'inline', 'b'), /text/);
});

test('probe reports all text strategies as encodable', () => {
    const r = probeViewOnceTextSupport();
    for (const s of ['inline', 'lia', 'viewOnceMessage', 'viewOnceMessageV2']) assert.equal(r[s].encodes, true, s);
});

test('lia strategy goes through { text, viewOnce: true } and produces a viewOnceMessage wrapper', async () => {
    const full = await generateViewOnceTextMessage(fakeSock(), JID, 'hello', 'lia');
    assert.ok(full.message.viewOnceMessage?.message?.extendedTextMessage || full.message.viewOnceMessage?.message?.conversation);
    assert.equal(isViewOnce({ message: full.message }), true);
});

test('quoted message is carried in contextInfo (inline)', async () => {
    const quoted = { key: { remoteJid: JID, id: 'Q1', fromMe: false }, message: { conversation: 'old' } };
    const full = await generateViewOnceTextMessage(fakeSock(), JID, 'hi', 'inline', { quoted });
    const back = proto.Message.decode(proto.Message.encode(full.message).finish());
    assert.equal(back.extendedTextMessage.contextInfo.stanzaId, 'Q1');
    assert.equal(back.extendedTextMessage.viewOnce, true);
});

test('auto sends exactly one message, with the custom id, and returns it', async () => {
    const sock = fakeSock();
    const full = await sendViewOnceTextWithSocket(sock, JID, 'Secret message', { messageId: 'CUSTOM_ID' });
    assert.equal(sock.relayed.length, 1);
    assert.equal(sock.relayed[0].opts.messageId, 'CUSTOM_ID');
    assert.equal(full.key.id, 'CUSTOM_ID');
    assert.equal(full.viewOnceTextStrategy, 'inline');
});

test('a failed relay falls through to the next strategy with the same id and no duplicate', async () => {
    const sock = fakeSock(1);
    const attempts = [];
    const full = await sendViewOnceTextWithSocket(sock, JID, 'x', { onAttempt: a => attempts.push(a) });
    assert.equal(sock.relayed.length, 1);
    assert.equal(full.viewOnceTextStrategy, 'lia');
    assert.deepEqual(attempts.map(a => a.ok), [false, true]);
});

test('explicit strategy never falls back to another one', async () => {
    const sock = fakeSock(1);
    await assert.rejects(() => sendViewOnceTextWithSocket(sock, JID, 'x', { strategy: 'inline' }), /No view-once text strategy/);
    assert.equal(sock.relayed.length, 0);
});

test('image fallback can be disabled; otherwise it is the last automatic step', async () => {
    const off = fakeSock(4);
    await assert.rejects(() => sendViewOnceTextWithSocket(off, JID, 'x', { imageFallback: false }));
    assert.equal(off.relayed.length, 0);
});

test('input validation', async () => {
    await assert.rejects(() => sendViewOnceTextWithSocket(fakeSock(), JID, ''), /non-empty/);
    await assert.rejects(() => sendViewOnceTextWithSocket(fakeSock(), JID, 'x', { strategy: 'nope' }), /Unknown/);
});

test('makeOnePixelPng is a valid 1x1 PNG', () => {
    const png = makeOnePixelPng([1, 2, 3]);
    assert.deepEqual([...png.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    assert.equal(png.readUInt32BE(16), 1);
    assert.equal(png.readUInt32BE(20), 1);
    const idatLen = png.readUInt32BE(33);
    assert.deepEqual([...inflateSync(png.subarray(41, 41 + idatLen))], [0, 1, 2, 3]);
});

test('socket aliases point at the same implementation', () => {
    const sock = makeWASocket({ logger: { level: 'silent', child() { return this; }, info() {}, debug() {}, warn() {}, error() {}, trace() {} } });
    assert.equal(sock.sendViewOnceText, sock.sendViewOnceTextMessage);
    assert.equal(sock.sendViewOnceText, sock.sendVotext);
    sock.end?.(undefined);
});
