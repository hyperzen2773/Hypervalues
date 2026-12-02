// link.html: shows what a link holds, makes a link from the JSON of a thing, and adds a link to "My links" (the
// extension that is only in this browser). Needs data.js, link_items.js and hvext.js.
(function () {
    const $ = id => document.getElementById(id);
    const MINE = 'local:my-links';
    let current = null;          // { kind, data, code }

    const say = (message, bad) => { const s = $('status'); s.textContent = message || ''; s.style.color = bad ? 'var(--error, #e5534b)' : ''; };
    const el = (tag, text) => { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; return n; };
    const NAMES = { extension: 'An extension', category: 'A category', value: 'A value', icon: 'The picture of a value', ideology: 'An ideology', questions: 'The questions of a category', question: 'A question', order: 'The order of groups', description: 'A text', stance: 'A stance', collection: 'A collection of links' };

    function show(kind, data, code) {
        const holder = $('result');
        holder.textContent = '';
        current = null;
        $('add').style.display = 'none';
        $('copy').style.display = 'none';
        const errors = HVExt.validateItem(kind, data);
        const head = el('h2', NAMES[kind] || kind);
        head.className = 'category-title';
        holder.appendChild(head);
        if (kind === 'icon' && !errors.length) {
            const r = HVPack.cleanSvg(data.svg);
            const img = new Image();
            img.alt = 'The picture';
            img.style.cssText = 'width:96px;height:96px;display:block;margin:8px auto';
            img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(r.svg);
            holder.appendChild(img);
        }
        const shown = Object.assign({}, data);
        if (kind === 'icon') shown.svg = (shown.svg.length > 200 ? shown.svg.slice(0, 200) + ' \u2026 (' + shown.svg.length + ' characters)' : shown.svg);
        const pre = el('pre', JSON.stringify(shown, null, 2));
        pre.style.cssText = 'white-space:pre-wrap;word-break:break-word;text-align:left;font-size:0.85rem;max-height:50vh;overflow:auto;margin:8px 0';
        holder.appendChild(pre);
        if (errors.length) {
            errors.slice(0, 6).forEach(e => { const p = el('p', '\u2022 ' + e); p.className = 'hv-caption'; p.style.color = 'var(--error, #e5534b)'; holder.appendChild(p); });
            say('This is not valid.', true);
            return;
        }
        current = { kind, data, code };
        say('This is valid.');
        $('copy').style.display = '';
        if (kind !== 'extension') $('add').style.display = '';
    }

    function read() {
        const text = $('input').value.trim();
        $('result').textContent = '';
        current = null;
        $('add').style.display = 'none';
        $('copy').style.display = 'none';
        if (!text) { say(''); return; }
        if (text[0] === '{') {
            let raw;
            try { raw = JSON.parse(text); } catch (e) { say('This is not JSON.', true); return; }
            if (!raw || typeof raw.kind !== 'string' || !HVItems.KINDS.includes(raw.kind)) { say('The JSON needs a "kind": ' + HVItems.KINDS.join(', ') + '.', true); return; }
            const kind = raw.kind;
            const data = Object.assign({}, raw);
            delete data.kind;
            const errors = HVExt.validateItem(kind, data);
            if (errors.length) { show(kind, data, null); return; }
            const code = HVItems.encode(kind, HVExt.normalize(kind, data));
            if (!code) { say('This is too big for a link.', true); return; }
            show(kind, data, code);
            say('The link is made (' + code.length + ' characters). Copy link copies it.');
            return;
        }
        const code = HVItems.codeFrom(text);
        const got = HVItems.decode(code);
        if (got.error) { say(got.error, true); return; }
        show(got.kind, got.data, code);
    }

    $('input').oninput = read;
    $('copy').onclick = () => {
        if (!current || !current.code) return;
        const link = HVItems.url(current.code);
        const done = () => say('The link is copied.');
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(link).then(done, () => say(link));
        else say(link);
    };
    $('add').onclick = async () => {
        if (!current || !current.code) { say('Paste the link, or make it from the JSON first.', true); return; }
        try {
            await HVData.ready;
            let record = await HVData.getRecord(MINE);
            if (!record) record = { url: MINE, meta: { name: 'My links', description: 'The links you added with \u201cAdd to my links\u201d. They are only in this browser.' }, entries: [{ kind: 'extension', data: { name: 'My links', description: 'The links you added with \u201cAdd to my links\u201d. They are only in this browser.' }, code: '' }], failed: [], fetchedAt: Date.now() };
            if (record.entries.some(e => e.code === current.code)) { say('It is already in My links.'); return; }
            record.entries.push({ kind: current.kind, data: HVExt.normalize(current.kind, current.data), code: current.code });
            record.fetchedAt = Date.now();
            await HVData.putRecord(record);
            const chosen = HVData.selected();
            if (!chosen.some(x => x.url === MINE)) { chosen.push({ url: MINE }); HVData.setSelected(chosen); }
            say('Added to My links. Open Extensions to see it; pages you have open need a reload.');
        } catch (e) { say('Your browser could not keep it: ' + (e && e.message ? e.message : ''), true); }
    };

    const fromHash = () => { if (location.hash.length > 1) { $('input').value = location.hash.slice(1); read(); } };
    window.addEventListener('hashchange', fromHash);
    fromHash();
})();
