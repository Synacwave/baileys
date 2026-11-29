import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLocationButtonCardPayload,
  buildLocationButtonCardAdditionalNodes,
  generateLocationButtonCard
} from '../lib/Utils/synacwave.js';

test('buildLocationButtonCardPayload maps fields', () => {
  const payload = buildLocationButtonCardPayload({
    text: 'Hello',
    footer: 'Footer',
    location: { latitude: 1.5, longitude: 2.5, name: 'N', address: 'A', thumbnail: Buffer.from('thumb') },
    buttons: [{ id: '.menu', text: 'Menu' }, { id: '.ping', text: 'Ping' }]
  });
  const bm = payload.buttonsMessage;
  assert.equal(bm.header, 'locationMessage');
  assert.equal(bm.headerType, 6);
  assert.equal(bm.contentText, 'Hello');
  assert.equal(bm.footerText, 'Footer');
  assert.equal(bm.locationMessage.degreesLatitude, 1.5);
  assert.equal(bm.locationMessage.degreesLongitude, 2.5);
  assert.equal(bm.locationMessage.name, 'N');
  assert.equal(bm.locationMessage.address, 'A');
  assert.ok(Buffer.isBuffer(bm.locationMessage.jpegThumbnail));
  assert.equal(bm.buttons.length, 2);
  assert.equal(bm.buttons[0].buttonId, '.menu');
  assert.equal(bm.buttons[0].buttonText.displayText, 'Menu');
  assert.equal(bm.buttons[0].type, 1);
});

test('additionalNodes include bot only for private jid', () => {
  const priv = buildLocationButtonCardAdditionalNodes('123@s.whatsapp.net');
  assert.ok(priv.some(n => n.tag === 'biz'));
  assert.ok(priv.some(n => n.tag === 'bot'));
  const group = buildLocationButtonCardAdditionalNodes('120@g.us');
  assert.ok(group.some(n => n.tag === 'biz'));
  assert.ok(!group.some(n => n.tag === 'bot'));
});

test('generateLocationButtonCard returns message without sending', () => {
  const sock = { user: { id: '123:1@s.whatsapp.net' } };
  const msg = generateLocationButtonCard('123@s.whatsapp.net', {
    text: 'Hi',
    footer: 'F',
    location: { latitude: 0, longitude: 0, name: 'X', address: 'Y' },
    buttons: [{ id: 'a', text: 'A' }]
  }, sock);
  assert.ok(msg.key?.id);
  assert.ok(msg.message?.buttonsMessage || msg.message);
  assert.ok(Array.isArray(msg.additionalNodes));
});
