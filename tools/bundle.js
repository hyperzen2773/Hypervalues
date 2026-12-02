// The tools check the code of the site against the data of an extension, because the site has no data of its own.
// They use the core extension (the repository hypervalues-core) by default: its file of links, links.txt. Where it is looked for:
//   1. HV_LINKS=path/to/links.txt (a different extension, or a copy of core somewhere else)
//   2. ./core/links.txt  (where the check workflow puts it)   3. ../hypervalues-core/links.txt   4. ../core/links.txt
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const kit = require('./linkkit');
const candidates = [process.env.HV_LINKS, path.join(root, 'core', 'links.txt'), path.join(root, '..', 'hypervalues-core', 'links.txt'), path.join(root, '..', 'core', 'links.txt')].filter(Boolean);
const file = candidates.find(f => fs.existsSync(f));
if (!file) {
    console.error('The tools need the data of the core extension and did not find it.\nClone https://github.com/hyperzen2773/hypervalues-core next to this repository (or into ./core), or set HV_LINKS=path/to/links.txt.');
    process.exit(2);
}
// the extension as the site keeps it (decoded once, here, the way the site does when it adds an extension)
const record = kit.HVExt.readFileSync('', fs.readFileSync(file, 'utf8'));
module.exports = {
    file,
    dir: path.dirname(file),
    record,
    // the questions the way the quiz plays them: { category: [ node, ... ] }
    tree() { const out = {}; record.entries.forEach(e => { if (e.kind === 'questions') out[e.data.category] = JSON.parse(JSON.stringify(e.data.questions)); }); return out; },
    // gives a vm context the extension, as a page of the site would have it from the browser
    prepare(ctx) { ctx.HV_INPUT = [JSON.parse(JSON.stringify(record))]; ctx.URL = URL; return ctx; }
};
