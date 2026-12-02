// Makes link_primer.js, the text that the pack link codec reads before it codes anything (see link_codec.js):
//   node tools/build_link_primer.js [--out file]
// THE PRIMER IS FROZEN. Once links made with it exist, never change link_primer.js: a link can only be read with the
// primer it was made with. If a better primer is wanted, make a new file with a new first letter of the code
// (VERSION in link_codec.js) and keep reading the old one.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const ctx = {};
vm.createContext(ctx); require('./bundle').prepare(ctx);
vm.runInContext(fs.readFileSync(path.join(root, 'data.js'), 'utf8').replace(/^const /gm, 'var '), ctx, { filename: 'data.js' });

const parts = [];
const add = (title, text) => { parts.push(text); };
const valueIds = [];
ctx.categories.forEach(cat => Object.keys(ctx.resultsMapping[cat] || {}).forEach(id => valueIds.push(id)));
const labels = [];
Object.keys(ctx.labelMapping).forEach(k => { if (!labels.includes(ctx.labelMapping[k])) labels.push(ctx.labelMapping[k]); });

// 1. what a pack looks like, written the way the codec writes it. These are read as packs (names in quotes are
// coded as the codec codes them), so the model learns the look of the coded text.
const samples = [];
const sample = (name, body) => samples.push(JSON.stringify(Object.assign({ name }, body)));
sample('Example pack', { values: { add: { economics: { mutual_credit: { name: 'Mutual Credit', definition: 'Members of a community issue credit to each other and trade with it, because money is a record of what people owe one another and needs no bank to create it.' } } }, edit: { social_market: { name: 'Social Market (example)' } }, remove: ['fair_tax'] }, ideologies: { add: { 'Mutualist Commons': { group: 'Custom', color: '#2a9d8f', definition: 'Producers trade with each other through mutual credit and keep what they make, because exchange between equals needs neither bosses nor landlords (Mutual Credit).', stances: { mutual_credit: 1, laissez_faire: -0.6, state_socialism: -0.8 } } }, edit: { 'National Syndicalism': { color: '#aa3333', stances: { mutual_credit: -0.5, laissez_faire: null } }, Marxism: { rename: 'Marxism (mine)', group: 'Custom', definition: 'A short text.' } }, remove: ['Neo-Nazism'] } });
sample('Server pack', { categories: { add: { philosophy: 'Philosophy' }, rename: { economics: 'Money' }, remove: ['culture'] }, tree: { philosophy: { questions: { q1: { text: 'Is there more to the world than matter?', options: [{ text: 'Yes', next: 'idealism' }, { text: 'No', next: 'materialism' }, { text: 'Not sure', next: 'q2' }] }, q2: { text: 'Can reason alone reach the truth?', options: [{ text: 'Yes', next: 'rationalism' }, { text: 'No', next: 'empiricism' }] } }, remove: ['q3'], root: 'q1' } }, values: { add: { philosophy: { idealism: { name: 'Idealism', definition: 'Reality is mental.' }, materialism: { name: 'Materialism', definition: 'Reality is matter.' } } } }, ideologies: { add: { 'My Ideology': { group: 'Custom', color: '#123456', definition: 'What it holds.', stances: { idealism: 0.8, materialism: -0.9, state_socialism: 0.35 } } } } });
// packs like the ones people make: an ideology with stances to values the site has
let seed = 12345;
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const pickOf = list => list[Math.floor(rnd() * list.length)];
for (let n = 0; n < 14; n++) {
    const stances = {};
    const count = 4 + Math.floor(rnd() * 12);
    for (let k = 0; k < count; k++) stances[pickOf(valueIds)] = Math.round((rnd() * 2 - 1) * 20) / 20;
    const colors = ['#2a9d8f', '#aa3333', '#335599', '#8a5a9e', '#c98a1b', '#3d7a4a'];
    sample('Pack ' + (n + 1), { ideologies: { add: { ['Custom ideology ' + (n + 1)]: { group: 'Custom', color: pickOf(colors), definition: 'A short text about what it holds.', stances } }, edit: n % 3 === 0 ? { [pickOf(labels)]: { stances: { [pickOf(valueIds)]: -0.5 } } } : undefined, remove: n % 4 === 0 ? [pickOf(labels)] : undefined } });
}

// 2. the names it will meet
add('ids', JSON.stringify(valueIds));
add('labels', JSON.stringify(labels));
add('categories', JSON.stringify(ctx.categories) + JSON.stringify(ctx.categoryTitles || {}));
const groups = [];
Object.keys(ctx.ideologyGroups || {}).forEach(k => groups.push(k));
if (groups.length) add('groups', JSON.stringify(groups));

// 3. how definitions are written: every value's, and the start of ideologies' (sampled)
const desc = ctx.descriptions || {};
const valueSet = new Set(valueIds);
const texts = [];
Object.keys(desc).forEach(k => { if (valueSet.has(k)) texts.push(String(desc[k])); });
const ideoTexts = Object.keys(desc).filter(k => !valueSet.has(k)).map(k => String(desc[k]).slice(0, 420));
const BUDGET = Number(process.env.PRIMER_IDEOLOGY_CHARS || 30000);
let used = 0;
for (let i = 0; i < ideoTexts.length && used < BUDGET; i += 3) { texts.push(ideoTexts[i]); used += ideoTexts[i].length; }
add('definitions', texts.join('\n'));

// 4. what an icon looks like
['economics/laissez_faire', 'authority/anarchism'].forEach(f => {
    const picture = require('./bundle').record.entries.find(e => e.kind === 'icon' && e.data.value === f.split('/')[1]);
    if (picture) add('icon', picture.data.svg.replace(/\s+/g, ' ').slice(0, 2600));
});

const primer = parts.join('\n');
const words = Array.from(new Set(valueIds.concat(labels, ctx.categories, Object.keys(ctx.ideologyGroups || {}))));
const out = process.argv.includes('--out') ? process.argv[process.argv.indexOf('--out') + 1] : path.join(root, 'link_primer.js');
fs.writeFileSync(out, '// FROZEN: never change this file once pack links exist. See tools/build_link_primer.js and link_codec.js.\n' +
    '// The names of the site that a link writes as two bytes (their place in this list is their code), the text the model reads\n' +
    '// first, and packs it reads last.\n' +
    'const HV_LINK_WORDS = ' + JSON.stringify(words) + ';\n' +
    'const HV_LINK_PRIMER = ' + JSON.stringify(primer) + ';\n' +
    'const HV_LINK_SAMPLES = ' + JSON.stringify(samples) + ';\n');
console.log('primer', primer.length, 'characters written to', out);
