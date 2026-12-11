// The page where extensions are chosen (extensions.html). Needs data.js and hvext.js.
// An extension is the link of a file of links (one link on each line, each holding a value, an ideology, a picture ...).
// Adding one downloads the file, reads every link (link_items.js), checks each (hvext.js), and keeps what they hold in
// this browser (IndexedDB), where data.js reads it. Everything an extension says is shown as text. Where two extensions give the same value id or ideology name, the person decides here.
(function () {
    const $ = id => document.getElementById(id);
    const params = new URLSearchParams(location.search);
    const backParam = params.get('back') || '';
    const back = /^[A-Za-z0-9_.-]+\.html(\?[^#]*)?(#.*)?$/.test(backParam) ? backParam : 'results.html';
    let chosen = HVData.selected();
    let busy = false;
    let registry = [];

    function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    }
    function say(message, bad) {
        const status = $('status');
        status.textContent = message || '';
        status.style.color = bad ? 'var(--error, #e5534b)' : '';
    }
    function button(text, run, extra) {
        const b = el('button', extra || '', text);
        b.type = 'button';
        b.onclick = run;
        return b;
    }
    // a button that needs a second tap within three seconds (what it does cannot be taken back with one tap)
    function twice(text, again, run) {
        const b = button(text, null);
        let timer = 0;
        b.onclick = () => {
            if (b.dataset.armed) { clearTimeout(timer); delete b.dataset.armed; b.textContent = text; run(); return; }
            b.dataset.armed = '1';
            b.textContent = again;
            timer = setTimeout(() => { delete b.dataset.armed; b.textContent = text; }, 3000);
        };
        return b;
    }
    const waiting = () => { say('Please wait: a file is still being read.'); };
    function host(url) { try { return new URL(url).host; } catch (e) { return url; } }
    function save() {
        if (!HVData.setSelected(chosen)) { say('Your browser could not keep the list of extensions.', true); return false; }
        return true;
    }
    const meta = url => HV_EXTENSIONS.find(x => x.url === url);
    const caption = text => { const c = el('span', 'hv-caption', text); c.style.cssText = 'margin:0;text-align:left'; return c; };

    function card(info, actions, note) {
        const box = el('div', 'hv-card');
        box.style.cssText = 'flex-direction:column;align-items:stretch;gap:10px';
        const main = el('div', 'hv-card-text');
        main.style.cssText = 'display:flex;flex-direction:column;gap:4px;min-width:0;text-align:left';
        main.appendChild(el('strong', '', info.name));
        if (info.description) main.appendChild(caption(info.description));
        const small = [info.author && 'by ' + info.author, info.license, info.counts, info.url && host(info.url)].filter(Boolean).join(' \u00b7 ');
        if (small) main.appendChild(caption(small));
        if (note) main.appendChild(caption(note));
        box.appendChild(main);
        const side = el('div', 'hv-card-actions');
        side.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px';
        actions.forEach(a => { a.style.flex = '1 1 auto'; side.appendChild(a); });
        box.appendChild(side);
        return box;
    }

    // ----- progress while files are downloaded
    function progress(done, total, failed) {
        $('progress').style.display = '';
        $('progress-bar').max = total;
        $('progress-bar').value = done;
        say('Reading ' + done + ' of ' + total + ' links' + (failed ? ' (' + failed + ' could not be read)' : '') + ' ...');
    }
    function endProgress() { $('progress').style.display = 'none'; }

    // ----- what is chosen
    function renderChosen() {
        const holder = $('chosen');
        holder.textContent = '';
        if (!chosen.length) holder.appendChild(el('p', 'hv-caption', 'Nothing is downloaded yet.'));
        chosen.forEach((item, at) => {
            const m = meta(item.url);
            const info = m ? { name: m.name, description: m.description, author: m.author, license: m.license, counts: m.values + ' values, ' + m.ideologies + ' ideologies', url: /^local:/.test(item.url) ? '' : item.url } : { name: item.url, url: item.url };
            const actions = [];
            if (at > 0) actions.push(button('Up', () => move(at, -1)));
            if (at < chosen.length - 1) actions.push(button('Down', () => move(at, 1)));
            const local = /^local:/.test(item.url);
            if (!local) {
                actions.push(button('Update', () => update(item.url)));
                actions.push(button('Share', () => share(item.url)));
            }
            actions.push(twice('Remove', 'Tap again to remove', () => remove(item.url)));
            holder.appendChild(card(info, actions, !m ? 'Not downloaded in this browser yet.' : (local ? 'The links you added with “Add to my links”.' : (m.failed ? m.failed + ' links could not be read. Update tries again.' : ''))));
        });
        renderContinue();
        $('continue').textContent = back === 'results.html' ? 'Continue' : 'Back to the page';
        $('order-note').style.display = chosen.length > 1 ? '' : 'none';
    }
    async function refresh() {
        try { await HVData.reload(); } catch (e) { /* the page shows what it has */ }
        renderChosen();
        renderConflicts();
        await renderItems();
    }
    async function move(at, step) {
        const next = chosen.slice();
        const [item] = next.splice(at, 1);
        next.splice(at + step, 0, item);
        chosen = next;
        if (save()) { say('The order is kept. When two extensions disagree, the first one wins until you decide below.'); await refresh(); }
    }
    async function remove(url) {
        chosen = chosen.filter(x => x.url !== url);
        try { await HVData.deleteRecord(url); } catch (e) { /* it is not in the list any more anyway */ }
        if (save()) { say('Removed. Answers to its values stay in this browser, and are used again if you add it back.'); await refresh(); }
    }
    function share(url) {
        const link = new URL('extensions.html', location.href);
        link.search = '?add=' + encodeURIComponent(url);
        const done = () => say('A link that offers this extension to whoever opens it is copied.');
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(link.href).then(done, () => say(link.href));
        else say(link.href);
    }

    // ----- downloading
    async function download(url, revalidate, prefetched) {
        const record = await HVExt.fetchExtension(url, { revalidate, onProgress: progress, prefetched });
        endProgress();
        if (!record.entries.some(e => e.kind === 'value' || e.kind === 'ideology')) throw new Error(record.failed[0] ? 'No value or ideology could be read from this file: line ' + record.failed[0].line + ' ' + record.failed[0].message + '.' : 'This extension has no values or ideologies yet.');
        try { await HVData.putRecord(record); } catch (e) { throw new Error('Your browser has no room to keep it, or does not allow it here. ' + (e && e.message ? e.message : '')); }
        if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
        return record;
    }
    function failedText(record) {
        if (!record.failed.length) return '';
        return ' ' + record.failed.length + ' links could not be read (for example line ' + record.failed.slice(0, 2).map(f => f.line + ': ' + f.message).join('; line ') + '). Update tries again.';
    }
    async function update(url) {
        if (busy) { waiting(); return; }
        busy = true;
        try {
            const before = meta(url);
            const record = await download(url, true);
            await refresh();
            const after = meta(url);
            say('Updated: ' + (after ? after.values + ' values, ' + after.ideologies + ' ideologies' : '') + (before ? ' (before: ' + before.values + ' and ' + before.ideologies + ')' : '') + '.' + failedText(record) + ' Pages you have open need a reload.');
        } catch (e) { endProgress(); say(e.message, true); }
        busy = false;
    }

    // what a link holds is shown first, and only added when the person says so
    let preview = null;
    async function offer(url) {
        if (busy) { waiting(); return; }
        busy = true;
        $('pending').textContent = '';
        say('Looking at ' + host(url) + ' ...');
        try {
            const got = await HVExt.fetchPreview(url);
            preview = got;
            const same = chosen.find(x => x.url === got.url);
            const listed = registry.find(x => x.url === got.url);
            const note = (listed && listed.status === 'reviewed' ? 'Reviewed by the project.' : 'Not reviewed by the project.') + ' It holds ' + got.links + ' links. Adding it reads all of them.';
            const actions = [
                button(same ? 'Update it' : 'Add it', () => confirmAdd(got.url)),
                button('Cancel', () => { $('pending').textContent = ''; say(''); })
            ];
            const box = card({ name: got.meta.name, description: got.meta.description, author: got.meta.author, license: got.meta.license, counts: got.links + ' links', url: got.url }, actions, note);
            box.style.outline = '2px solid var(--text-dim)';
            $('pending').appendChild(box);
            say('');
            box.scrollIntoView({ block: 'nearest' });
        } catch (e) { say(e.message, true); }
        busy = false;
    }
    async function confirmAdd(url) {
        if (busy) { waiting(); return; }
        busy = true;
        $('pending').textContent = '';
        try {
            const record = await download(url, false, preview);
            if (!chosen.some(x => x.url === url)) chosen.push({ url });
            const kept = save();
            if (kept) await refresh();
            $('link').value = '';
            // when the browser could not keep the choice, its message stays: "Added" would be false (the other pages find no data)
            if (kept) say('Added: ' + record.meta.name + '.' + failedText(record));
        } catch (e) { endProgress(); say(e.message, true); }
        busy = false;
    }

    // ----- single links: every link of what is chosen can be unticked
    const KINDS = [['pack', 'Packs'], ['value', 'Values'], ['ideology', 'Ideologies'], ['category', 'Categories'], ['icon', 'Icons'], ['questions question', 'Questions'], ['stance', 'Stances'], ['description', 'Definitions'], ['order', 'Order']];
    let tab = 'value', shown = [];
    const indexes = {}, extra = new Set(); // extra: what is ticked in a list that is neither the main one nor downloaded
    const main = () => (registry.find(x => x.status === 'reviewed') || {}).url;
    const selectedByDefault = url => url === main() || chosen.some(x => x.url === url);
    const mainOn = gone => (indexes[main()] || []).some(row => !gone.has(row[0]));
    const isOn = (item, gone) => item.core ? mainOn(gone) : selectedByDefault(item.url) ? !gone.has(item.key) : extra.has(item.key);
    // everything that can be chosen: the index of each listed file, and what was downloaded from any other link
    async function items() {
        const all = [];
        Object.keys(indexes).forEach(url => indexes[url].forEach(([key, kind, name, picture, code]) => all.push({ url, key, kind, code, name, picture: picture && new URL('preview/' + picture + '.svg', url).href, more: new URL('preview/' + key + '.json', url).href })));
        if (indexes[main()]) all.unshift({ url: main(), key: 'core', kind: 'pack', core: true, name: 'HyperValues Core', lines: ['The main set: ' + indexes[main()].length + ' links.'] });
        for (const source of chosen.filter(x => !indexes[x.url])) {
            const record = await HVData.getRecord(source.url).catch(() => null);
            (record ? record.entries : []).forEach(e => all.push({ url: source.url, key: HVData.keyOf(e.code), kind: e.kind, name: HVData.labelOf(e.data), svg: e.kind === 'icon' ? e.data.svg : e.data.icon, lines: HVData.detailOf(e.data, HVData.namesOf(record.entries)) }));
        }
        return all;
    }
    // a picture is fetched only when its tile comes on screen
    const seen = new IntersectionObserver(found => found.forEach(x => {
        if (!x.isIntersecting) return;
        seen.unobserve(x.target);
        fetch(x.target.dataset.src).then(r => r.ok ? r.text() : Promise.reject()).then(svg => { x.target.src = HVData.svgUri(svg); }).catch(() => {});
    }), { rootMargin: '200px' });
    let folded = true, modal = null;
    function closeModal() { if (!modal) return; modal.remove(); modal = null; HVUI.lockScroll(false); }
    document.addEventListener('keydown', event => { if (event.key === 'Escape') closeModal(); });
    async function openDetails(item, picture) {
        const lines = item.lines || await fetch(item.more).then(r => r.ok ? r.json() : Promise.reject()).catch(() => ['The details could not be loaded.']);
        closeModal();
        const wrap = el('div', 'hv-modal'), box = el('div', 'hv-modal-body');
        wrap.setAttribute('role', 'dialog');
        wrap.setAttribute('aria-modal', 'true');
        wrap.setAttribute('aria-label', item.name);
        wrap.onclick = event => { if (event.target === wrap) closeModal(); };
        box.appendChild(HVUI.round('x', 'Close', closeModal, true));
        if (picture && picture.src) { const img = el('img', 'result-icon'); img.src = picture.src; img.alt = ''; box.appendChild(img); }
        box.appendChild(el('h2', '', item.name));
        lines.forEach(line => { const p = el('p', '', line); p.style.overflowWrap = 'anywhere'; box.appendChild(p); });
        wrap.appendChild(box);
        document.body.appendChild(wrap);
        HVUI.lockScroll(true);
        modal = wrap;
    }
    function toggle(item, tile) {
        const gone = new Set(HVData.off()), on = !isOn(item, gone);
        if (item.core) {
            indexes[main()].forEach(([key]) => { if (on) gone.delete(key); else gone.add(key); });
            if (!HVData.setOff(Array.from(gone))) { say('Your browser could not keep the choice.', true); return; }
        } else if (!selectedByDefault(item.url)) { if (on) extra.add(item.key); else extra.delete(item.key); }
        else {
            if (on) gone.delete(item.key); else gone.add(item.key);
            if (!HVData.setOff(Array.from(gone))) { say('Your browser could not keep the choice.', true); return; }
        }
        tile.classList.toggle('hv-set-aside', !on);
        tile.replaceChild(pickButton(item, tile, on), tile.lastChild);
        renderContinue();
    }
    function pickButton(item, tile, on) {
        if (item.code) return HVUI.round('go', 'Open in the Custom Pages: ' + item.name, () => { location.href = 'pack.html#' + item.code; }, true);
        const b = HVUI.round(on ? 'check' : 'plus', (on ? 'Take out ' : 'Put in ') + item.name, () => toggle(item, tile), true);
        b.setAttribute('aria-pressed', String(on));
        return b;
    }
    // the files that something is ticked in and that are not here yet
    const missing = () => registry.map(x => x.url).filter(url => !meta(url) && (url === main() ? !chosen.length && (!indexes[url] || mainOn(new Set(HVData.off()))) : (indexes[url] || []).some(row => extra.has(row[0]))));
    function renderContinue() {
        const ready = chosen.length > 0 && chosen.every(item => meta(item.url));
        const gone = new Set(HVData.off());
        // with everything taken out there is nothing to use
        const any = !indexes[main()] || mainOn(gone) || extra.size > 0 || chosen.some(x => x.url !== main() && (indexes[x.url] ? indexes[x.url].some(row => !gone.has(row[0])) : true));
        $('continue').style.display = (ready || missing().length) && any ? '' : 'none';
    }
    async function downloadTicked() {
        for (const url of missing()) {
            if (url !== main()) {
                const gone = new Set(HVData.off());
                indexes[url].forEach(([key]) => { if (extra.has(key)) gone.delete(key); else gone.add(key); });
                HVData.setOff(Array.from(gone));
            }
            await offer(url);
            if (preview) await confirmAdd(preview.url);
        }
        renderContinue();
    }
    async function renderItems() {
        const all = await items();
        $('picker').style.display = all.length ? '' : 'none';
        $('kinds').textContent = '';
        KINDS.forEach(([kind, name]) => {
            const b = button('', () => { tab = kind; renderItems(); }, 'hv-bar-item' + (kind === tab ? ' hv-on' : ''));
            b.appendChild(el('span', '', name));
            $('kinds').appendChild(b);
        });
        const gone = new Set(HVData.off());
        const section = el('div', 'category-section'), flex = el('div', 'values-flex-container');
        seen.disconnect();
        const tiles = all.filter(item => tab.split(' ').includes(item.kind)).map(item => {
            const on = item.code ? true : isOn(item, gone);
            const tile = el('div', 'result-item' + (on ? '' : ' hv-set-aside')), open = el('a');
            open.href = '#';
            open.style.cssText = 'display:contents;color:inherit;text-decoration:none';
            open.onclick = event => { event.preventDefault(); openDetails(item, open.querySelector('img')); };
            tile.appendChild(open);
            if (item.picture || item.svg) {
                const img = el('img', 'result-icon');
                img.alt = '';
                if (item.svg) img.src = HVData.svgUri(item.svg); else { img.dataset.src = item.picture; seen.observe(img); }
                open.appendChild(img);
            }
            const name = el('p', 'result-text');
            setName(name, item.name);
            open.appendChild(name);
            const source = registry.find(x => x.url === item.url);
            const tag = el('span', 'hv-caption', item.url === main() ? 'Core' : source ? 'Community' : 'Added');
            tag.style.cssText = 'font-size:0.65rem;margin:0 0 4px;border:1px solid var(--card-border);border-radius:8px;padding:0 6px';
            tile.appendChild(tag);
            tile.appendChild(pickButton(item, tile, on));
            tile.dataset.find = item.name.toLowerCase();
            flex.appendChild(tile);
            return tile;
        });
        // one button folds the whole list of the open tab
        const title = el('h2', 'category-title hv-foldable', KINDS.find(k => k[0] === tab)[1]), fold = el('button', 'hv-fold');
        fold.type = 'button';
        fold.innerHTML = HVUI.svg('down');
        fold.setAttribute('aria-label', 'Open or close the list');
        title.appendChild(fold);
        const setFold = () => { section.classList.toggle('hv-collapsed', folded); fold.setAttribute('aria-expanded', String(!folded)); };
        title.onclick = () => { folded = !folded; setFold(); fitNames(section); };
        section.append(title, flex);
        setFold();
        $('values-container').textContent = '';
        $('values-container').appendChild(section);
        hvAddSearch(flex, tiles, []);
        fitNames($('values-container'));
    }

    // ----- conflicts: two extensions give the same value id or ideology name
    function renderConflicts() {
        const holder = $('conflicts');
        holder.textContent = '';
        const list = HVData.tables.conflicts;
        $('conflicts-title').style.display = list.length ? '' : 'none';
        $('conflicts-note').style.display = list.length ? '' : 'none';
        list.forEach(c => {
            const key = c.kind + ':' + c.key;
            const box = el('div', 'hv-card');
            box.style.cssText = 'flex-direction:column;align-items:stretch;gap:10px';
            const main = el('div', '');
            main.style.cssText = 'display:flex;flex-direction:column;gap:4px;text-align:left';
            main.appendChild(el('strong', '', (c.kind === 'value' ? 'The value ' : 'The ideology ') + '\u201c' + c.options[0].name + '\u201d' + (c.kind === 'value' ? ' (id ' + c.key + ')' : '')));
            c.options.forEach(o => main.appendChild(caption(o.extension + ': ' + o.name + (o.definition ? ' \u2014 ' + o.definition.slice(0, 120) + (o.definition.length > 120 ? '\u2026' : '') : ''))));
            const now = !c.decision ? 'Now: the first extension wins (' + c.options[0].extension + '). Nobody has decided.' :
                c.decision.both ? 'Decided: keep both. The later ones get a new ' + (c.kind === 'value' ? 'id' : 'name') + ' and their own ideologies and questions point at them.' :
                    'Decided: use ' + ((c.options.find(o => o.url === c.decision.use) || c.options[0]).extension) + '.';
            main.appendChild(caption(now));
            box.appendChild(main);
            const side = el('div', '');
            side.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px';
            c.options.forEach(o => side.appendChild(button('Use ' + o.extension, () => decide(key, { use: o.url }))));
            side.appendChild(button('Keep both', () => decide(key, { both: true })));
            if (c.decision) side.appendChild(button('Undo', () => decide(key, null)));
            Array.from(side.children).forEach(b => { b.style.flex = '1 1 auto'; });
            box.appendChild(side);
            holder.appendChild(box);
        });
    }
    async function decide(key, decision) {
        HVData.setDecision(key, decision);
        await refresh();
        say('Kept. Pages you have open need a reload.');
    }

    // ----- the list of extensions that people have sent in
    $('add-link').onclick = () => { const url = $('link').value.trim(); if (url) offer(url); };
    $('link').onkeydown = event => { if (event.key === 'Enter') $('add-link').click(); };
    $('continue').onclick = async () => {
        await downloadTicked();
        if (chosen.length && chosen.every(item => meta(item.url))) location.href = back;
    };

    (async function start() {
        await HVData.ready;
        renderChosen();
        renderConflicts();
        try {
            const res = await fetch('registry.json');
            const data = await res.json();
            registry = Array.isArray(data.extensions) ? data.extensions.filter(x => x && typeof x.url === 'string' && typeof x.name === 'string') : [];
        } catch (e) { registry = []; }
        await Promise.all(registry.map(x => fetch(x.url.replace(/\.txt$/, '.index.json')).then(r => r.ok ? r.json() : Promise.reject()).then(rows => { indexes[x.url] = rows; }).catch(() => {})));
        renderContinue();
        await renderItems();
        // chosen but not downloaded (the browser lost the files): download again
        for (const item of chosen.filter(x => !meta(x.url))) await update(item.url);
        const add = params.get('add');
        // a browser that does not let the page keep anything (private mode, blocked storage) loses the choice at once
        let keeps = true;
        try { localStorage.setItem('hv_probe', '1'); localStorage.removeItem('hv_probe'); } catch (e) { keeps = false; }
        if (!keeps) say('This browser does not let the page keep anything, so your extensions and answers are lost when the page is closed. Try another browser, or leave private mode.', true);
        else if (add) await offer(add);

    })();
})();
