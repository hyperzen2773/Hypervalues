// Adds the ideology "Gay Techno-Fascism" (a meme ideology, Third Position group, placed right after Techno-Fascism):
// data.js (group, order, color, definition, stances) and ideology_scores.json. Safe to run again: it replaces its own entry.
// Run from the repo root:  node tools/add_gay_techno_fascism.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
const LABEL = 'Gay Techno-Fascism';
const AFTER = 'Techno-Fascism';
const COLOR = '#e0338f';
const KEY = 'state_capitalism|alternative_modernism|permissivism|autocracy|Imperialism|transhumanism';
// [value, stance, sentence ending in the bracketed name(s)]; stances under 0.5 have no sentence
const ROWS = [
    ['transhumanism', 1, `Bodies and minds are upgraded through cybernetics, gene therapy and gender-affirming medicine, because a glittering future citizen should be free to remake the self as an engineered work of art (Transhumanism).`],
    ['prometheanism', .7, `Automation and machines are expected to master nature and end drudgery, since a state of robots can free everyone for leisure, fashion and spectacle (Prometheanism).`],
    ['neoluddism', -.8, `Resistance to machines is mocked, because nostalgia for handicraft and rural simplicity looks dull next to neon cities and chrome (against Neo-Luddism).`],
    ['permissivism', 1, `Consensual private life is left entirely to individuals, since the state cares about loyalty and style and not about whom people love or how they dress (Permissivism).`],
    ['regimentalism', .8, `Citizens march in matching uniforms in grand parades and youth corps, because shared drill and choreography make belonging feel dazzling (Regimentalism).`],
    ['civil_libertarianism', -.7, `Privacy and free speech against the state are denied, so that the leader's image and the official aesthetic cannot be questioned or heckled (against Civil Libertarianism).`],
    ['autocracy', 1, `A single leader holds absolute power as a fabulous icon, because a charismatic figure unites the people more fully than committees can (Autocracy).`],
    ['partocracy', .6, `One party, run like a fashion house and a fan club, directs politics, since a unified movement can enforce a consistent look and message (Partocracy).`],
    ['representative_democracy', -.9, `Elected representatives who pass laws on citizens' behalf are dismissed, because dull debate and lobbying cannot compete with decisive and theatrical leadership (against Representative Democracy).`],
    ['racial_nationalism', -.9, `Belonging by blood, ancestry and race is rejected, because anyone who joins the project and dazzles in its service counts as a full citizen (against Racial Nationalism; against Ethnic Nationalism).`],
    ['ethnic_nationalism', -.8],
    ['civic_nationalism', .6, `Citizenship rests on loyalty to the state and participation in its spectacle, since membership is earned by devotion and not by birth (Civic Nationalism).`],
    ['alternative_modernism', .9, `A new path to modernity is charted outside the existing mainstream, because a movement of outcasts can invent a style that no old party owns (Alternative Modernism).`],
    ['postmodernism', .6, `Irony, camp and shifting symbols are used on purpose, since truth and ideology are treated as costumes that can be put on for effect (Postmodernism).`],
    ['social_progressivism', .6, `Active social action against discrimination protects and celebrates sexual and gender minorities by decree, since acceptance is enforced as part of the official image (Social-Progressivism).`],
    ['traditionalist_conservatism', -.8, `Inherited custom, church and family hierarchy are discarded, because the new order must break with a stern and dowdy past (against Traditionalist Conservatism).`],
    ['state_capitalism', .7, `The state runs glamorous enterprises commercially to earn revenue, since a rich government can afford grand spectacle and ever more impressive technology (State Capitalism).`],
    ['laissez_faire', -.6, `Protecting property and contracts only, with no state direction of production, is rejected because the state must steer industry toward its splendid projects (against Laissez-Faire).`],
    ['Imperialism', .6, `The state projects its power and its image abroad, even into space, since a bright empire proves its vigour by expansion (Imperialism).`],
    ['Isolationism', -.6, `Withdrawal behind borders and refusal of war are rejected, because a state with such splendid machines should demonstrate them in conquest and display (against Isolationism; against Pacifism).`],
    ['pacifism', -.7],
    ['Cosmopolitanism', .3], ['secular_humanism', .4], ['amoralism', .4], ['technocapitalism', .3], ['extropianism', .4], ['posthumanism', .4],
    ['civil_liberalism', -.4], ['conservatism', -.4], ['religious_traditionalism', -.4], ['centralism', .4], ['Interventionism', .4], ['dirigisme', .4], ['technocracy', .4]
];
const INTRO = `A satirical internet-meme ideology in which a sleek technological state is staged as a glamorous spectacle of shimmering uniforms, parades and robots, open to anyone who serves it with flair.`;
const DESC = INTRO + ' ' + ROWS.filter(r => r[2]).map(r => r[2]).join(' ');
const SCORES = ROWS.map(r => r[0] + ':' + r[1]).join('|').replace(/:(-?)0\./g, ':$1.');

const q = s => JSON.stringify(s);
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function blockRange(src, name) {
    const s = src.indexOf('const ' + name + ' = {');
    if (s < 0) throw new Error('cannot find ' + name);
    return [s, src.indexOf('\n};', s)];
}
function lineOf(src, name, re, what) {                      // the line of a block that matches re
    const [s, e] = blockRange(src, name);
    const m = re.exec(src.slice(s, e));
    if (!m) throw new Error('cannot find ' + what);
    const from = s + m.index, to = src.indexOf('\n', from) + 1;
    return { from, to };
}
const insertAfter = (src, r, line) => src.slice(0, r.to) + line + src.slice(r.to);
const replaceLine = (src, r, line) => src.slice(0, r.from) + line + src.slice(r.to);

const dataPath = path.join(root, 'data.js');
let src = fs.readFileSync(dataPath, 'utf8');
const ctx = { localStorage: { getItem() { return null; }, setItem() {} }, console };
vm.createContext(ctx);
vm.runInContext(src.replace(/^const /gm, 'var '), ctx);
// checks: values exist, signs and brackets agree
const names = {};
Object.keys(ctx.resultsMapping).forEach(c => Object.keys(ctx.resultsMapping[c]).forEach(v => { names[v] = ctx.resultsMapping[c][v]; }));
ROWS.forEach(([value, stance, text]) => {
    if (!names[value]) throw new Error('no value called ' + value + ' in this data.js');
    if (!(Math.abs(stance) <= 1) || stance === 0) throw new Error('bad stance for ' + value);
    if (Math.abs(stance) >= .5 && !text && !ROWS.some(r => r[2] && r[2].includes('(against ' + names[value] + ')') || r[2] && r[2].includes('; against ' + names[value] + ')'))) throw new Error('no sentence for ' + value);
    if (text) {
        const want = '(' + (stance < 0 ? 'against ' : '') + names[value];
        if (!text.includes(want)) throw new Error('the sentence for ' + value + ' must name ' + want + ')');
    }
});
if (!ctx.ideologyScores[AFTER]) throw new Error('there is no ideology called ' + AFTER + ' to place the new one after');

const exists = src.includes('    ' + q(LABEL) + ': ');
if (exists) {
    const [ds] = blockRange(src, 'descriptions');
    src = replaceLine(src, lineOf(src, 'descriptions', new RegExp('^    ' + esc(q(LABEL)) + ': .*$', 'm'), 'the old definition'), '    ' + q(LABEL) + ': ' + q(DESC) + ',\n');
    src = replaceLine(src, lineOf(src, 'ideologyScores', new RegExp('^    ' + esc(q(LABEL)) + ': .*$', 'm'), 'the old stances'), '    ' + q(LABEL) + ': ' + q(SCORES) + ',\n');
    console.log('data.js: definition and stances replaced');
} else {
    const group = Object.keys(ctx.ideologyGroups).find(g => ctx.ideologyGroups[g].includes(AFTER));
    if (!group) throw new Error(AFTER + ' is in no group');
    const g = src.indexOf('    ' + q(group) + ': [');
    const close = src.indexOf('\n    ]', g);
    src = src.slice(0, close) + ',\n        ' + q(LABEL) + src.slice(close);
    if (src.includes(q(KEY))) throw new Error('the value set of the new ideology already belongs to another ideology');
    src = insertAfter(src, lineOf(src, 'labelMapping', new RegExp('^    "[^"\\n]+": ' + esc(q(AFTER)) + ',?$', 'm'), 'the order entry of ' + AFTER), '    ' + q(KEY) + ': ' + q(LABEL) + ',\n');
    src = insertAfter(src, lineOf(src, 'labelColors', new RegExp('^    ' + esc(q(AFTER)) + ': .*$', 'm'), 'the color of ' + AFTER), '    ' + q(LABEL) + ': ' + q(COLOR) + ',\n');
    src = insertAfter(src, lineOf(src, 'descriptions', new RegExp('^    ' + esc(q(AFTER)) + ': .*$', 'm'), 'the definition of ' + AFTER), '    ' + q(LABEL) + ': ' + q(DESC) + ',\n');
    src = insertAfter(src, lineOf(src, 'ideologyScores', new RegExp('^    ' + esc(q(AFTER)) + ': .*$', 'm'), 'the stances of ' + AFTER), '    ' + q(LABEL) + ': ' + q(SCORES) + ',\n');
    console.log('data.js updated');
}
fs.writeFileSync(dataPath, src);

const jsonPath = path.join(root, 'ideology_scores.json');
const raw = fs.readFileSync(jsonPath, 'utf8');
const im = raw.match(/^\{\r?\n( +)"/);
const copy = JSON.parse(raw);
const hasD = 'd' in (copy[Object.keys(copy)[0]] || {});
copy[LABEL] = hasD ? { d: DESC, s: SCORES } : { s: SCORES };
fs.writeFileSync(jsonPath, JSON.stringify(copy, null, im ? im[1].length : 0) + (raw.endsWith('\n') ? '\n' : ''));
console.log('ideology_scores.json updated');
