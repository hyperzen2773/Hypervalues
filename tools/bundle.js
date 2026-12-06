// The tools check the code of the site against the data of an extension, because the site has no data of its own.
// They use the core extension (the repository hypervalues-core) by default: its file of links, links.txt. Where it is looked for:
//   1. HV_LINKS=path/to/links.txt (a different extension, or a copy of core somewhere else)
//   2. ./core/links.txt  (where the check workflow puts it)   3. ../hypervalues-core/links.txt   4. ../core/links.txt
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const root = path.join(__dirname, '..');
const kit = require('./linkkit');
const candidates = [process.env.HV_LINKS, path.join(root, 'core', 'links.txt'), path.join(root, '..', 'hypervalues-core', 'links.txt'), path.join(root, '..', 'core', 'links.txt')].filter(Boolean);
const file = candidates.find(f => fs.existsSync(f));
if (!file) {
    console.error('The tools need the data of the core extension and did not find it.\nClone https://github.com/hyperzen2773/hypervalues-core next to this repository (or into ./core), or set HV_LINKS=path/to/links.txt.');
    process.exit(2);
}
// the extension as the site keeps it (decoded once, here, the way the site does when it adds an extension).
// Decoding every link takes about half a minute and every check is a process of its own, so the decoded record is kept in
// the temporary folder, under a name made from the file of links and the scripts that read links: a change to either one
// makes a new name, so a kept record is never out of date. HV_NO_CACHE=1 decodes again.
const text = fs.readFileSync(file, 'utf8');
function decode() {
    if (process.env.HV_NO_CACHE) return kit.HVExt.readFileSync('', text);
    const hash = crypto.createHash('sha256').update(text);
    ['link_primer.js', 'pack.js', 'link_codec.js', 'link_items.js', 'hvext.js'].forEach(name => hash.update(fs.readFileSync(path.join(kit.site, name))));
    const kept = path.join(os.tmpdir(), 'hv-record-' + hash.digest('hex').slice(0, 24) + '.json');
    try { return JSON.parse(fs.readFileSync(kept, 'utf8')); } catch (e) { /* not kept yet */ }
    const decoded = kit.HVExt.readFileSync('', text);
    try {
        const part = kept + '.' + process.pid;       // written whole, then renamed, so another check never reads half of it
        fs.writeFileSync(part, JSON.stringify(decoded));
        fs.renameSync(part, kept);
    } catch (e) { /* the temporary folder cannot be written: the record is just not kept */ }
    return decoded;
}
const record = decode();
module.exports = {
    file,
    dir: path.dirname(file),
    record,
    // the questions the way the quiz plays them: { category: [ node, ... ] }
    tree() { const out = {}; record.entries.forEach(e => { if (e.kind === 'questions') out[e.data.category] = JSON.parse(JSON.stringify(e.data.questions)); }); return out; },
    // gives a vm context the extension, as a page of the site would have it from the browser
    prepare(ctx) { ctx.HV_INPUT = [JSON.parse(JSON.stringify(record))]; ctx.URL = URL; return ctx; }
};
