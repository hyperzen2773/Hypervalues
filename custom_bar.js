// The results page in custom mode: the name of the pack next to the version, a line if the pack could not be used, and four
// more icons in the strip at the top (edit the pack, import a pack, export it, a link to it). Needs pack.js and custom_ui.js.
// A pack is a file of changes to the site's data (see pack.js).
const HVCustomBar = (function () {
    const custom = typeof HVPack !== 'undefined' && typeof HVUI !== 'undefined' && HVPack.isCustom();
    const pack = custom ? HVPack.active() : null;
    if (custom) {
        const version = document.querySelector('.title-container .version-text');
        if (version && pack && pack.name) {
            version.textContent += ' \u00b7 ' + pack.name;
            if (HVPack.report.skipped.length) version.title = HVPack.report.skipped.slice(0, 20).join('\n');
        }
        if (HVPack.report.errors.length) {
            const anchor = document.querySelector('.title-container');
            if (anchor) {
                const error = document.createElement('p');
                error.className = 'hv-error';
                error.textContent = HVPack.report.errors[0];
                anchor.parentNode.insertBefore(error, anchor.nextSibling);
            }
        }
    }
    // puts the icons in the strip, before the one given
    function add(strip, before) {
        if (!custom) return;
        const items = [HVUI.barItem('edit', 'Edit', () => { location.href = 'editor.html'; })];
        const importItem = HVUI.barItem('import', 'Import');
        if (HVUI.hasChanges()) HVUI.arm(importItem, 'import', HVUI.importPack); else importItem.onclick = HVUI.importPack;
        items.push(importItem);
        if (pack) {
            items.push(HVUI.barItem('export', 'Export', () => HVPack.download(pack)));
            items.push(HVUI.barItem('link', 'Link', () => HVUI.copyPackLink(pack)));
        }
        items.forEach(item => strip.insertBefore(item, before || null));
    }
    return { add };
})();
