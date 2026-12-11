// Choosing single links, and what a value link may hold
const assert = require('assert');
const HVData = require('vm').runInNewContext(require('fs').readFileSync(__dirname + '/../data.js', 'utf8') + ';HVData', {});
const HVExt = require('../hvext.js');
const e = (code, kind, data) => ({ code, kind, data });
const record = { url: 'u', entries: [e('c', 'category', { id: 'k', title: 'K' }), e('v', 'value', { id: 'a', category: 'k', name: 'A', icon: '<svg/>' }),
    e('w', 'value', { id: 'b', category: 'k', name: 'B' })] };
const codes = off => Array.from(HVData.without([record], off.map(HVData.keyOf))[0].entries, x => x.code).join('');
[[[], 'cvw'], [['w'], 'cv'], [['c'], 'cvw'], [['c', 'v', 'w'], '']].forEach(([off, want]) => assert.strictEqual(codes(off), want, 'off ' + off));
assert.ok(HVData.merge([record], {}).valueIcons.a, 'the picture inside a value link is used');
assert.ok(HVExt.validateItem('value', { id: 'a', category: 'k', name: 'A', icon: 5 }).length, 'a bad picture is refused');
assert.ok(HVExt.validateItem('collection', { codes: ['x'] }).length, 'collection is gone');
const built = require('./build_index.js').indexOf(record.entries);
assert.deepStrictEqual(built.items.map(r => r.slice(1).join()), ['category,K', 'value,A,' + HVData.keyOf('<svg/>'), 'value,B']);
assert.deepStrictEqual(Array.from(HVData.detailOf({ id: 'a', name: 'A', category: 'k', description: 'Text', stances: { v: 0.5 } }, { k: 'Kind', v: 'Vee' })), ['Category: Kind', 'Text', 'Vee: +0.5']);
const kit = require('./linkkit.js');
HVExt.useCodec(kit.HVItems, kit.HVPack, kit.HVLink);
assert.deepStrictEqual(HVExt.readFileSync('x', 'not-a-link').entries.length, 0, 'a broken line is still refused');
console.log('select: ok');
