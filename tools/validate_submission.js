// Checks a pack that someone pasted into an issue:  node tools/validate_submission.js issue_body.txt
// It takes the first ```json block of the text (or the whole text), reads it with the validation of pack.js and
// prints a short report in Markdown. Exit code 0: a valid pack, 1: not valid, 2: no pack found.
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const root = path.join(__dirname, '..');

const text = fs.readFileSync(process.argv[2] || 0, 'utf8');
const block = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
const json = (block ? block[1] : text).trim();
if (!json.startsWith('{')) { console.log('No pack was found. Paste the text of the pack file between two lines of three backticks.'); process.exit(2); }

const ctx = {
    console,
    atob: t => Buffer.from(t, 'base64').toString('binary'),
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} }
};
vm.createContext(ctx); require('./bundle').prepare(ctx);
['data.js', 'pack.js', 'scoring.js'].forEach(file => {
    const code = fs.readFileSync(path.join(root, file), 'utf8').replace(/^const (HV|HVPack|resultsMapping|categories|categoryTitles|descriptions|ideologyScores|labelColors|ideologyGroups|labelMapp\w*)\b/gm, 'var $1');
    vm.runInContext(code, ctx, { filename: file });
});
const result = vm.runInContext('HVPack.parseText', ctx)(json);
if (!result.pack || result.errors.length) {
    console.log('The pack is **not valid**:\n');
    result.errors.slice(0, 10).forEach(error => console.log('- ' + error));
    if (result.errors.length > 10) console.log(`- and ${result.errors.length - 10} more`);
    process.exit(1);
}
console.log('The pack is **valid**: ' + vm.runInContext('HVPack.summary', ctx)(result.pack) + '.');
