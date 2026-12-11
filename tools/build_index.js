// node tools/build_index.js <folder of links.txt>: writes <name>.index.json ([key, kind, label, picture]) and preview/<picture>.svg
const fs = require('fs'), path = require('path'), vm = require('vm');
const kit = require('./linkkit.js'), HVExt = require('../hvext.js');
const HVData = vm.runInNewContext(fs.readFileSync(__dirname + '/../data.js', 'utf8') + ';HVData', {});
function indexOf(entries) {
    const icons = {}, pictures = {}, details = {};
    entries.forEach(e => { if (e.kind === 'icon') icons[e.data.value] = e.data.svg; });
    const items = entries.map(e => {
        const key = HVData.keyOf(e.code), row = [key, e.kind, HVData.labelOf(e.data)];
        details[key] = HVData.detailOf(e.data);
        const svg = e.kind === 'icon' ? e.data.svg : e.kind === 'value' && (icons[e.data.id] || e.data.icon);
        if (svg) { const id = HVData.keyOf(svg); pictures[id] = svg; row.push(id); }
        return row;
    });
    return { items, pictures, details };
}
module.exports = { indexOf };
if (require.main === module) {
    HVExt.useCodec(kit.HVItems, kit.HVPack);
    const dir = process.argv[2], out = path.join(dir, 'preview');
    fs.rmSync(out, { recursive: true, force: true });
    fs.mkdirSync(out);
    ['links', 'community'].forEach(name => {
        const { items, pictures, details } = indexOf(HVExt.readFileSync(name, fs.readFileSync(path.join(dir, name + '.txt'), 'utf8')).entries);
        fs.writeFileSync(path.join(dir, name + '.index.json'), JSON.stringify(items));
        Object.keys(pictures).forEach(key => fs.writeFileSync(path.join(out, key + '.svg'), pictures[key]));
        Object.keys(details).forEach(key => fs.writeFileSync(path.join(out, key + '.json'), JSON.stringify(details[key])));
        console.log(name + ': ' + items.length + ' links, ' + Object.keys(pictures).length + ' pictures');
    });
}
