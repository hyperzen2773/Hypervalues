// The browser scripts that make and read links (link_primer.js, link_codec.js, pack.js, link_items.js, hvext.js), loaded
// in a Node context, so that the tools, the bots and the repositories of extensions use the very code the site uses.
//   const kit = require('./linkkit');  kit.HVItems.encode('value', {...});  kit.HVExt.fetchExtension(url)
// From another repository: SITE=path/to/the/site node ... (the folder with these scripts).
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const site = process.env.SITE ? path.resolve(process.env.SITE) : path.join(__dirname, '..');
const ctx = { console, URL, TextEncoder, TextDecoder, atob: t => Buffer.from(t, 'base64').toString('binary'), btoa: t => Buffer.from(t, 'binary').toString('base64'), fetch: (...a) => fetch(...a), setTimeout, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } };
vm.createContext(ctx);
// the scripts declare their names with const; a context keeps them reachable by name only as var
['link_primer.js', 'pack.js', 'link_codec.js', 'link_items.js', 'hvext.js'].forEach(file => {
    const code = fs.readFileSync(path.join(site, file), 'utf8').replace(/^(?:const|let) (HV\w*)\b/gm, 'var $1');
    vm.runInContext(code, ctx, { filename: file });
});
ctx.HVExt.useCodec(ctx.HVItems, ctx.HVPack);
module.exports = { HVItems: ctx.HVItems, HVExt: ctx.HVExt, HVLink: ctx.HVLink, HVPack: ctx.HVPack, site };
