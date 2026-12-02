// What happens when someone sends the link of an extension (the "Send an extension" issue form):
//   node tools/extension_intake.js issue_body.txt result.json [--register]
// It finds the link in the text, downloads the file of links, reads and checks every link (hvext.js), writes the result as
// JSON (ok, url, name, description, report in Markdown) and prints the report. With --register and a good extension, it
// is added to registry.json as "unreviewed" (a link already listed is not added again).
// Exit code: 0 good, 1 not good, 2 no link.
const fs = require('fs');
const path = require('path');
const kit = require('./linkkit');
const root = path.join(__dirname, '..');
const [bodyFile, outFile] = process.argv.slice(2);
const register = process.argv.includes('--register');

const body = fs.readFileSync(bodyFile, 'utf8');
const found = body.match(/https?:\/\/[^\s<>()"'`]+/);
const finish = (result, code) => { fs.writeFileSync(outFile, JSON.stringify(result)); console.log(result.report); process.exit(code); };
if (!found) finish({ ok: false, report: 'No link was found. Paste the address of the file of links (it starts with https://).' }, 2);
const url = found[0].replace(/[.,;]+$/, '');

(async () => {
    let record;
    try { record = await kit.HVExt.fetchExtension(url); } catch (e) { finish({ ok: false, url, report: 'The extension at ' + url + ' is **not valid**:\n\n- ' + e.message }, 1); return; }
    const result = kit.HVExt.validateRecord(record);
    if (result.errors.length) {
        finish({ ok: false, url, report: 'The extension at ' + url + ' is **not valid**:\n\n' + result.errors.slice(0, 10).map(e => '- ' + e).join('\n') + (result.errors.length > 10 ? '\n- and ' + (result.errors.length - 10) + ' more' : '') }, 1);
        return;
    }
    const clip = (text, n) => String(text || '').replace(/\s+/g, ' ').trim().slice(0, n);
    const meta = record.meta;
    const entry = { url: record.url, name: clip(meta.name, 60), description: clip(meta.description, 300), status: 'unreviewed' };
    const registryFile = path.join(root, 'registry.json');
    const registry = JSON.parse(fs.readFileSync(registryFile, 'utf8'));
    const sameUrl = registry.extensions.find(x => x.url === entry.url);
    const sameName = registry.extensions.find(x => x.url !== entry.url && x.name.toLowerCase() === entry.name.toLowerCase());
    if (sameName) { finish({ ok: false, url, report: 'The extension at ' + url + ' is valid, but an extension named "' + entry.name + '" is already listed. Choose another name.' }, 1); return; }
    let listed = false;
    if (register && !sameUrl) {
        registry.extensions.push(entry);
        fs.writeFileSync(registryFile, JSON.stringify(registry, null, 2) + '\n');
        listed = true;
    }
    const s = result.stats;
    finish({
        ok: true, url: record.url, name: entry.name, description: entry.description, listed,
        report: 'The extension at ' + url + ' is **valid**: **' + entry.name + '**, with ' + s.values + ' values, ' + s.ideologies + ' ideologies, ' + s.categories + ' categories, ' + s.questions + ' questions and ' + s.icons + ' pictures.' +
            (sameUrl ? '\n\nIt is already in the list.' : (listed ? '\n\nIt is added to the list as *not reviewed*. Anyone can now choose it on the Extensions page.' : '')) +
            (result.warnings.length ? '\n\nNotes: ' + result.warnings.length + ' (for example, a value without a picture, or a stance on a value another extension must give).' : '')
    }, 0);
})();
