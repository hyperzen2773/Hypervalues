// The page a pack link opens (pack.html#code): it shows what the pack holds and asks nothing but one tap to use it.
// The pack is checked as any pack file is; the pack that was in use is kept in the editor's history.
(function () {
    const DISCORD = 'https://discord.gg/Ba9Av3WSeG';
    const view = document.getElementById('pack-view');
    function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    }
    const entry = (icon, label, onClick) => HVUI.barItem(icon, label, onClick);
    const discord = () => HVUI.barItem(null, 'Discord', null, { href: DISCORD, img: 'discord.svg' });
    const menu = () => entry('home', 'Menu', () => { location.href = 'index.html'; });
    function row(items) { const box = el('div', 'hv-pills'); items.forEach(i => box.appendChild(i)); return box; }
    function letter(name) {
        const first = (Array.from(String(name).trim())[0] || '?').toUpperCase().replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        return HVPack.svgUri('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="50" fill="#8b949e"/><text x="50" y="50" font-family="sans-serif" font-size="52" font-weight="700" fill="#ffffff" text-anchor="middle" dominant-baseline="central">' + first + '</text></svg>');
    }
    function show(pack) {
        view.textContent = '';
        const name = el('span', 'label-bubble');
        name.style.cssText = 'background-color: var(--card-bg); color: var(--text-primary); border: 1px solid var(--card-border); font-size: 1.6rem; padding: 10px 28px; margin: 6px;';
        setName(name, pack.name);
        view.appendChild(row([name]));
        view.appendChild(el('p', 'hv-caption', HVPack.summary(pack)));

        const values = [];
        Object.keys(pack.values.add).forEach(cat => Object.keys(pack.values.add[cat]).forEach(id => values.push(pack.values.add[cat][id])));
        if (values.length) {
            const flex = el('div', 'values-flex-container');
            values.slice(0, 12).forEach(v => {
                const tile = el('div', 'result-item');
                const img = el('img', 'result-icon');
                img.alt = '';
                img.src = v.icon ? HVPack.svgUri(v.icon) : letter(v.name);
                img.style.borderRadius = '50%';
                tile.appendChild(img);
                const text = el('p', 'result-text');
                setName(text, v.name);
                tile.appendChild(text);
                flex.appendChild(tile);
            });
            view.appendChild(flex);
        }
        const labels = Object.keys(pack.ideologies.add);
        if (labels.length) {
            const box = el('div', 'hv-pills');
            labels.slice(0, 12).forEach(label => {
                const node = el('span', 'label-bubble');
                node.style.cssText = 'background-color: ' + pack.ideologies.add[label].color + '; color: ' + hvInk(pack.ideologies.add[label].color) + '; font-size: 1.1rem; margin: 6px; padding: 8px 22px;';
                setName(node, label);
                box.appendChild(node);
            });
            view.appendChild(box);
        }
        const stored = HVPack.storedPack();
        const replacing = !!stored && HVPack.summary(stored) !== 'no changes';
        view.appendChild(HVUI.bar([entry('check', 'Use this pack', () => {
            HVX.snapshotPack(true);
            if (!HVPack.savePack(pack)) { HVUI.toast('The pack could not be saved in this browser.', true); return; }
            HVPack.setCustom(true);
            location.href = 'results.html';
        }), discord(), menu()]));
        if (replacing) view.appendChild(el('p', 'hv-caption', 'Your current pack is kept in History.'));
        fitNames(view);
    }
    function refuse(message) {
        view.textContent = '';
        view.appendChild(el('p', 'hv-caption', message));
        view.appendChild(HVUI.bar([discord(), menu()]));
    }
    const code = HVLink.codeFrom(location.hash.slice(1));
    if (!code) { refuse('This page opens a pack link.'); return; }
    view.appendChild(el('p', 'hv-caption', '\u2026'));
    setTimeout(() => {
        let result = null;
        try { result = HVLink.decode(code); } catch (e) { result = { pack: null, errors: ['This is not a pack link.'] }; }
        if (result.pack && !result.errors.length) show(result.pack); else refuse(result.errors[0] || 'This is not a pack link.');
    }, 30);
})();
