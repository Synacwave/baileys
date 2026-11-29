// Compile-only check of the public declarations: tsc --noEmit -p test/tsconfig.json
import type { SynacwaveSocketExtensions, ViewOnceTextResult } from '../lib/index.js';
declare const Buffer: any;
declare const sock: SynacwaveSocketExtensions;
async function main() {
    const r: ViewOnceTextResult = await sock.sendViewOnceText('j', 'secret', { messageId: 'ID', strategy: 'auto', imageFallback: false });
    await sock.sendVotext('j', 'x', { strategies: ['inline', 'viewOnceMessageV2'] });
    await sock.sendRichMessage('j', { headerText: 'h', contentText: 'c', code: 'x', language: 'javascript' });
    await sock.sendTable('j', [['a'], ['b']], { title: 't' });
    await sock.sendInstagramProfile('j', { username: 'u', verified: true });
    await sock.sendAlbumMessage('j', [{ image: Buffer.alloc(0) }, { video: Buffer.alloc(0) }]);
    await sock.sendList('j', { sections: [{ rows: [{ id: '1', title: 'a' }] }] });
    await sock.addToFavorites(['a@s.whatsapp.net'], { current: [] });
    return r.viewOnceTextStrategy;
}
void main;
