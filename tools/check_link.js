// Checks of pack links (link_codec.js and link_primer.js):  node tools/check_link.js
// A link made today must be read forever, so this keeps links that were made once and checks that they still give the
// same pack, and that a pack still gives the same link. If the first check fails, link_primer.js or link_codec.js was
// changed, and every link already shared is lost: undo the change (a better primer is a new first letter of the code).
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.join(__dirname, '..');

const store = {};
const ctx = {
    console, TextEncoder, TextDecoder,
    atob: text => Buffer.from(text, 'base64').toString('binary'),
    localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } }
};
vm.createContext(ctx); require('./bundle').prepare(ctx);
['data.js', 'pack.js', 'link_primer.js', 'link_codec.js'].forEach(file => vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8').replace(/^const /gm, 'var '), ctx, { filename: file }));
const HVPack = ctx.HVPack, HVLink = ctx.HVLink;
let failures = 0;
const check = (ok, message) => { if (!ok) { failures++; console.log('FAIL  ' + message); } else console.log('ok    ' + message); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const valid = raw => { const r = HVPack.validate(raw); if (r.errors.length) throw new Error(r.errors.join('; ')); return r.pack; };

// ----- packs, and the links they gave when this check was written
const PACKS = {
    tiny: { format: 'hypervalues-pack', version: 1, name: 'Tiny', values: { add: { economics: { mutual_credit: { name: 'Mutual Credit', definition: 'Members of a community issue credit to each other and trade with it.' } } } } },
    ideology: { format: 'hypervalues-pack', version: 1, name: 'Server pack', ideologies: { add: { 'Mutualist Commons': { group: 'Custom', color: '#2a9d8f', definition: 'Producers trade with each other through mutual credit and keep what they make.', stances: { laissez_faire: -0.6, state_socialism: -0.8, globalism: 0.7 } } }, edit: { Marxism: { color: '#aa3333', stances: { laissez_faire: null, imperialism: -0.5 } } }, remove: ['Neo-Nazism'] } },
    everything: { format: 'hypervalues-pack', version: 1, name: 'Everything', categories: { add: { games: 'Games' }, rename: { economics: 'Money' }, remove: ['culture'] }, values: { add: { games: { luck: { name: 'Luck', definition: 'Fortune decides.' } } }, edit: { laissez_faire: { name: 'Free Markets', category: 'games' } }, remove: ['fair_tax'] }, ideologies: { add: { 'Gamblers \u00e9 \u4e2d\u6587 "quoted" \\ slash': { group: 'Custom', color: '#000000', definition: 'Line one.\nLine two with a tab\t and \u2603.', stances: { luck: 1 } } } }, tree: { games: { questions: { q1: { text: 'Do you like luck?', options: [{ text: 'Yes', next: 'luck' }, { text: 'No', next: 'q2' }] }, q2: { text: 'Fair?', options: [{ text: 'Yes', next: 'luck' }] } }, root: 'q1' } } }
};
const GOLDEN = {
    tiny: 'akFyvih6umWEBuj9A',
    ideology: 'asKy4aIWCQnqbSAx_wkqf_fnrhPU-SfLeoa7ouAez3P1A',
    everything: 'apU5UzQGFrjqxOfo0NR0QporBEUqpKGk6e3Zu-G2a0XUtaamE7Y4okYmKbbRvATTLUh5Yip_h1LPiKkoqifR4TvHu__XcocXbEszq07kUCPQkptidSRErDrEsSbGexY11ZRLJx3Zlr7kycspB1cVcSz8qFdJG3R4nX-dZe-9gm_o4eD6bZC72AhIvIKj4ed-W8BYB3LuE9_jZ6BGjIp-pNF'
};
const names = Object.keys(PACKS);
let t0 = Date.now();
const codes = {};
names.forEach(n => { codes[n] = HVLink.encode(valid(PACKS[n])); });
const first = Date.now() - t0;
if (process.argv.includes('--golden')) { console.log(JSON.stringify(codes, null, 2)); process.exit(0); }
names.forEach(n => check(codes[n] === GOLDEN[n], `the link of the "${n}" pack is the same as when it was first made`));
names.forEach(n => {
    const got = HVLink.decode(GOLDEN[n]);
    check(!got.errors.length && same(got.pack, valid(PACKS[n])), `the saved link of "${n}" gives the pack back`);
});
check(first < 6000, `the first link takes ${first} ms (it reads the primer once)`);
t0 = Date.now();
HVLink.encode(valid(PACKS.ideology));
check(Date.now() - t0 < 400, `the next link takes ${Date.now() - t0} ms`);

// ----- many packs, including awkward text
let seed = 99;
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const pick = a => a[Math.floor(rnd() * a.length)];
const valueIds = [];
vm.runInContext('categories.forEach(c => Object.keys(resultsMapping[c]).forEach(id => valueIdsOut.push(id)))', Object.assign(ctx, { valueIdsOut: valueIds }));
const odd = ['plain words', 'quote " inside', 'back\\slash', 'new\nline', 'tab\there', 'caf\u00e9 \u00fc\u00f1\u00ee', '\u4e2d\u6587\u5b57', 'emoji \ud83d\ude00', '</script><b>x</b>', '\u0001\u0002 control', 'a'.repeat(300), "it's"];
let bad = 0, total = 0, longest = 0;
for (let n = 0; n < 90; n++) {
    const pack = { format: 'hypervalues-pack', version: 1, name: 'Fuzz ' + n };
    if (rnd() < 0.7) pack.values = { add: { economics: { ['fuzz_value_' + n]: { name: pick(odd).slice(0, 60) || 'x', definition: pick(odd) } } } };
    if (rnd() < 0.8) { const stances = {}; for (let k = 0; k < 1 + Math.floor(rnd() * 14); k++) stances[pick(valueIds)] = rnd() < 0.15 ? null : Math.round((rnd() * 2 - 1) * 100) / 100; pack.ideologies = { add: { ['Fuzz ideology ' + n + ' ' + pick(odd).slice(0, 12)]: { group: 'Custom', color: '#' + Math.floor(rnd() * 0xffffff).toString(16).padStart(6, '0'), definition: pick(odd), stances: Object.fromEntries(Object.entries(stances).filter(e => e[1] !== null)) } } }; }
    let expected;
    try { expected = valid(pack); } catch (e) { continue; }
    total++;
    const code = HVLink.encode(expected);
    const got = HVLink.decode(code);
    longest = Math.max(longest, code.length);
    if (got.errors.length || !same(got.pack, expected)) { bad++; if (bad < 4) { console.log('  roundtrip failed', got.errors); console.log('  expected', JSON.stringify(expected).slice(0, 700)); console.log('  got     ', JSON.stringify(got.pack).slice(0, 700)); } }
}
check(total >= 30 && bad === 0, `${total} awkward packs (quotes, newlines, unicode, control characters) give themselves back`);
check(/^[A-Za-z0-9_-]+$/.test(codes.everything), 'a link has only letters, digits, - and _');

// ----- what is not a link
const nasty = ['', 'a', 'b8AAQAAA', 'a!!!!', 'a' + 'A'.repeat(50), 'a_____________________', 'a\u0000', '<script>', 'a8AAQAAAxxxx', 'ZZZZZZ'];
let threw = 0;
nasty.forEach(text => { try { const r = HVLink.decode(text); if (r.pack && !r.errors.length && text !== '') { /* a valid pack from garbage is fine as long as it is a valid pack */ } } catch (e) { threw++; console.log('  threw for', JSON.stringify(text), e.message); } });
check(threw === 0, 'text that is not a link is refused, never an error');
const flipped = codes.ideology.slice(0, 9) + (codes.ideology[9] === 'A' ? 'B' : 'A') + codes.ideology.slice(10);
const f = HVLink.decode(flipped);
check(f.pack === null || !same(f.pack, valid(PACKS.ideology)), 'a changed letter does not give the same pack');
const huge = HVLink.decode('a' + '_'.repeat(8) + 'A'.repeat(100));
check(huge.pack === null, 'a length that is too long is refused at once');
t0 = Date.now();
HVLink.decode('a8AAQAAA');
check(Date.now() - t0 < 2000, 'a refused link is quick');
// a link of about 60 letters that claims 399999 bytes would keep the page busy for seconds: its letters cannot hold that much
t0 = Date.now();
const bomb = HVLink.decode(HVLink.toLetters(399999, new Uint8Array(45)));
check(bomb.pack === null && Date.now() - t0 < 200, 'a link that claims far more bytes than its letters can hold is refused at once (' + (Date.now() - t0) + ' ms)');

// ----- size
const small = HVLink.encode(valid(PACKS.ideology));
const plain = Buffer.from(JSON.stringify(PACKS.ideology)).toString('base64');
check(small.length < plain.length * 0.5, `a pack of one ideology is ${small.length} letters, against ${plain.length} for its plain text in base64`);
check(HVLink.codeFrom('https://x.github.io/Hypervalues/pack.html#' + small) === small, 'the code is found in a pasted address');

console.log(failures ? failures + ' check(s) failed' : 'all checks passed');
process.exit(failures ? 1 : 0);
