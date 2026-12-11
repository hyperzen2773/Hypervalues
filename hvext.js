// Extensions: the checks of each kind of link, and getting an extension from a link. Used by extensions.html and
// link.html, by the tools of this repository and by the repositories of extensions (they read this file from here).
//
// An extension is a file of text with one link on each line (the links of link_items.js: each one holds a value, an
// ideology, a picture ... inside itself). The first is the link of the extension (name, author ...). Lines that are empty or
// start with # are ignored. A line may be the whole address of a link or only its code. See EXTENSIONS.md.
// What a link holds is only data: every field is checked here, its texts are shown with textContent and never as HTML, links
// must be https, and a picture is an SVG that has been cleaned (HVPack.cleanSvg).
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory(); else root.HVExt = factory();
})(typeof self !== 'undefined' ? self : this, function () {
    const MAX_LINES = 20000;
    const MAX_FILE = 60 * 1024 * 1024;                 // the text of a file of links
    const CAT_ID = /^[a-z][a-z0-9_]{0,40}$/;
    const VALUE_ID = /^[A-Za-z][A-Za-z0-9_]*$/;
    const COLOR = /^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/;
    const CONTROL = /[\u0000-\u001f\u007f]/;
    const isObject = x => x !== null && typeof x === 'object' && !Array.isArray(x);
    const reserved = text => text in Object.prototype;
    const text = (x, allowEmpty) => typeof x === 'string' && (allowEmpty || x.trim().length > 0) && !/[\u0000-\u0008\u000b-\u001f\u007f]/.test(x);
    const line = x => typeof x === 'string' && x === x.trim() && x.length >= 1 && !CONTROL.test(x) && !reserved(x);
    const https = x => { try { return new URL(x).protocol === 'https:'; } catch (e) { return false; } };
    const absolute = x => { try { const u = new URL(x); return u.protocol === 'https:' || (u.protocol === 'http:' && /^(localhost|127\.0\.0\.1)$/.test(u.hostname)); } catch (e) { return false; } };

    // the codec (link_items.js) and the SVG cleaner (pack.js) are given by whoever loads this: a page has them as globals
    let codec = null, pack = null;
    const items = () => codec || (typeof HVItems !== 'undefined' ? HVItems : null);
    const cleaner = () => pack || (typeof HVPack !== 'undefined' ? HVPack : null);
    let packLinks = null;
    function useCodec(c, p, l) { codec = c; pack = p; packLinks = l; }

    const questionErrors = (q, where, ids) => {
        const errors = [];
        if (!isObject(q) || typeof q.id !== 'string' || !line(q.id) || /[|:]/.test(q.id)) return [where + 'the id of a question is not valid.'];
        if (q.options === undefined) return errors;
        if (!text(q.text || '', true)) errors.push(where + 'Question "' + q.id + '": "text" must be text.');
        if (!Array.isArray(q.options) || !q.options.length) { errors.push(where + 'Question "' + q.id + '" has no options.'); return errors; }
        q.options.forEach((o, k) => {
            if (!isObject(o) || !text(o.text) || typeof o.next !== 'string' || !o.next) errors.push(where + 'Question "' + q.id + '", option ' + (k + 1) + ': needs "text" and "next".');
            else if (o.color !== undefined && (typeof o.color !== 'string' || !COLOR.test(o.color))) errors.push(where + 'Question "' + q.id + '", option ' + (k + 1) + ': "color" must be like #aa33cc.');
        });
        return errors;
    };

    // The checks of what one link holds, one for each kind of link: check(data, err), where err(message) adds an error
    const idOf = pattern => data => typeof data === 'string' && pattern.test(data) && !reserved(data);
    const isValueId = idOf(VALUE_ID);
    const isCategoryId = x => typeof x === 'string' && CAT_ID.test(x);
    const isScore = n => typeof n === 'number' && isFinite(n) && n >= -1 && n <= 1;
    function pictureErrors(svg, field, err) {
        if (typeof svg !== 'string' || svg.length > 400000) { err(field + ' must be the text of an SVG (at most 400 KB).'); return; }
        const c = cleaner();
        if (c) { const r = c.cleanSvg(svg); if (!r.svg) err('The picture is not usable: ' + r.error); }
    }
    const KIND_CHECKS = {
        extension(data, err) {
            if (!line(data.name)) err('"name" is missing.');
            ['description', 'author', 'license'].forEach(k => { if (data[k] !== undefined && !text(data[k], true)) err('"' + k + '" must be text.'); });
            if (data.homepage !== undefined && data.homepage !== '' && !https(data.homepage)) err('"homepage" must be an https link.');
        },
        category(data, err) {
            if (!idOf(CAT_ID)(data.id)) err('"id" must be small letters, digits and _, starting with a letter.');
            if (!line(data.title)) err('"title" is missing.');
        },
        value(data, err) {
            if (!isValueId(data.id)) err('"id" must be letters, digits and _, starting with a letter.');
            if (!isCategoryId(data.category)) err('"category" must be the id of a category.');
            if (!line(data.name)) err('"name" is missing.');
            if (data.definition !== undefined && !text(data.definition, true)) err('"definition" must be text.');
            if (data.source !== undefined && !(data.source === '' || data.source === 'ai' || https(data.source))) err('"source" must be empty, "ai" or an https link.');
            if (data.icon !== undefined) pictureErrors(data.icon, '"icon"', err);
        },
        icon(data, err) {
            if (!isValueId(data.value)) err('"value" must be the id of a value.');
            pictureErrors(data.svg, '"svg"', err);
        },
        ideology(data, err) {
            if (!line(data.name) || data.name.includes('|') || data.name === 'No exact match') err('"name" is not valid.');
            if (data.group !== undefined && !line(data.group)) err('"group" must be text.');
            if (typeof data.color !== 'string' || !COLOR.test(data.color)) err('"color" must be like #aa33cc.');
            if (!text(data.definition || '', true)) err('"definition" must be text.');
            if (!isObject(data.stances)) err('"stances" must be an object { value id: -1 to 1 }.');
            else Object.keys(data.stances).forEach(id => {
                if (!VALUE_ID.test(id) || reserved(id)) err('a stance names "' + id + '", which is not a value id.');
                else if (!isScore(data.stances[id])) err('the stance on "' + id + '" must be a number from -1 to 1.');
            });
            if (data.keys !== undefined && (!Array.isArray(data.keys) || data.keys.some(k => typeof k !== 'string' || CONTROL.test(k)))) err('"keys" must be a list of texts.');
        },
        questions(data, err) {
            if (!isCategoryId(data.category)) err('"category" must be the id of a category.');
            if (!Array.isArray(data.questions) || !data.questions.length) { err('"questions" must be a list.'); return; }
            const ids = new Set();
            data.questions.forEach(q => { questionErrors(q, '', ids).forEach(err); if (isObject(q)) { if (ids.has(q.id)) err('the id "' + q.id + '" is used twice.'); ids.add(q.id); } });
        },
        question(data, err) {
            if (!isCategoryId(data.category)) err('"category" must be the id of a category.');
            questionErrors(data.question, '', null).forEach(err);
        },
        order(data, err) {
            if (!Array.isArray(data.groups) || data.groups.some(g => !isObject(g) || !line(g.name) || !Array.isArray(g.ideologies) || g.ideologies.some(n => typeof n !== 'string'))) err('"groups" must be [ { name, ideologies: [ names ] } ].');
        },
        description(data, err) {
            if (!line(data.name)) err('"name" is missing.');
            if (!text(data.text, true)) err('"text" must be text.');
        },
        stance(data, err) {
            if (!line(data.ideology)) err('"ideology" must be the name of an ideology.');
            if (typeof data.value !== 'string' || !VALUE_ID.test(data.value)) err('"value" must be the id of a value.');
            if (!isScore(data.score)) err('"score" must be a number from -1 to 1.');
        }
    };

    // The errors of what one link holds, by kind (at most 30)
    function validateItem(kind, data) {
        const errors = [], err = m => { if (errors.length < 30) errors.push(m); };
        if (!isObject(data)) return ['The link must hold an object.'];
        if (Object.prototype.hasOwnProperty.call(KIND_CHECKS, kind)) KIND_CHECKS[kind](data, err);
        else err('Unknown kind of link: ' + kind);
        return errors;
    }
    // The picture is kept as the cleaner makes it
    function normalize(kind, data) {
        const field = { icon: 'svg', value: 'icon' }[kind], c = cleaner();
        if (field && data[field] && c) { const r = c.cleanSvg(data[field]); if (r.svg) return Object.assign({}, data, { [field]: r.svg }); }
        return data;
    }

    // ----- a file of links
    // the lines of a file: [ { number, code } ]
    function lines(textOfFile) {
        const out = [];
        String(textOfFile).split(/\r?\n/).forEach((raw, i) => {
            const t = raw.trim();
            if (!t || t[0] === '#') return;
            out.push({ number: i + 1, code: items().codeFrom(t) });
        });
        return out;
    }
    const tick = () => new Promise(resolve => setTimeout(resolve, 0));

    // Reads a file of links into what is kept: { url, meta, entries: [ { kind, data, code } ], failed: [ { line, message } ] }.
    // A line that cannot be read or is not valid is left out and listed in "failed"; the rest is kept.
    function addCode(record, code, number) {
        const got = items().decode(code);
        if (got.error) {
            // a line may also be a pack link: it is listed, and opened in the Custom Pages
            const links = packLinks || (typeof HVLink !== 'undefined' ? HVLink : null);
            let found = null;
            try { found = links && links.decode(code); } catch (e) { found = null; }
            if (found && found.pack && !found.errors.length) { record.entries.push({ kind: 'pack', data: { name: found.pack.name || 'Pack' }, code }); return; }
        }
        if (got.error) { record.failed.push({ line: number, message: got.error }); return; }
        const errors = validateItem(got.kind, got.data);
        if (errors.length) { record.failed.push({ line: number, message: got.kind + ': ' + errors[0] }); return; }
        record.entries.push({ kind: got.kind, data: normalize(got.kind, got.data), code });
    }
    function finish(record) {
        const meta = record.entries.find(e => e.kind === 'extension');
        record.meta = meta ? meta.data : { name: record.url };
        return record;
    }
    function start(url, textOfFile) {
        const list = lines(textOfFile);
        if (list.length > MAX_LINES) throw new Error('The file has more than ' + MAX_LINES + ' lines.');
        return { list, record: { url, entries: [], failed: [], fetchedAt: Date.now() } };
    }
    // onProgress(done, total, failed) is called as it goes, and the page gets a turn between some lines
    async function readFile(url, textOfFile, onProgress) {
        const { list, record } = start(url, textOfFile);
        let done = 0;
        for (const item of list) {
            addCode(record, item.code, item.number);
            done++;
            if (done % 8 === 0) { if (onProgress) onProgress(done, list.length, record.failed.length); await tick(); }
        }
        if (onProgress) onProgress(list.length, list.length, record.failed.length);
        return finish(record);
    }
    // the same, all at once (the tools and the bots)
    function readFileSync(url, textOfFile) {
        const { list, record } = start(url, textOfFile);
        list.forEach(item => addCode(record, item.code, item.number));
        return finish(record);
    }

    // How the entries of a record fit together. A stance on a value the extension does not have is a note: the value may
    // come from another extension.
    function validateRecord(record) {
        const errors = [], warnings = [];
        const stats = { categories: 0, values: 0, ideologies: 0, questions: 0, icons: 0 };
        if (!record.entries.some(e => e.kind === 'extension')) errors.push('The file has no link of kind "extension" (the name of the extension).');
        const ids = new Set(), cats = new Set(), labels = new Set(), icons = new Set();
        record.entries.forEach(e => {
            const d = e.data;
            if (e.kind === 'category') cats.add(d.id);
            if (e.kind === 'value') { if (ids.has(d.id)) errors.push('The value id "' + d.id + '" is used twice in this extension.'); ids.add(d.id); }
            if (e.kind === 'ideology') { if (labels.has(d.name)) errors.push('The ideology "' + d.name + '" is listed twice.'); labels.add(d.name); }
            if (e.kind === 'icon') icons.add(d.value);
            if (e.kind === 'questions') stats.questions += d.questions.filter(q => isObject(q) && q.options).length;
            if (e.kind === 'question' && d.question.options) stats.questions++;
        });
        stats.categories = cats.size; stats.values = ids.size; stats.ideologies = labels.size; stats.icons = icons.size;
        record.entries.forEach(e => {
            const d = e.data;
            if (e.kind === 'value' && !cats.has(d.category)) warnings.push('The category "' + d.category + '" of the value "' + d.id + '" is not in this extension (it must come from another one).');
            if (e.kind === 'value' && !icons.has(d.id)) warnings.push('The value "' + d.id + '" has no picture (a gray circle with its first letter is shown).');
            if (e.kind === 'icon' && !ids.has(d.value)) warnings.push('A picture is for the value "' + d.value + '", which this extension does not have.');
            if (e.kind === 'ideology') Object.keys(d.stances).forEach(id => { if (!ids.has(id)) warnings.push('"' + d.name + '" has a stance on "' + id + '", which this extension does not have.'); });
        });
        (record.failed || []).forEach(f => errors.push('Line ' + f.line + ': ' + f.message));
        return { errors, warnings: warnings.slice(0, 100), stats };
    }

    // ----- getting an extension from a link
    function checkLink(url) {
        let address;
        try { address = new URL(url); } catch (e) { throw new Error('This is not a link.'); }
        if (!absolute(address.href)) throw new Error('The link must start with https://');
        return address.href;
    }
    async function getText(href, options) {
        let res;
        try { res = await fetch(href, { credentials: 'omit', redirect: 'follow', cache: options && options.revalidate ? 'no-cache' : 'default' }); } catch (e) { throw new Error('The file could not be reached (is the link right, and does the site allow other sites to read it?).'); }
        if (!res.ok) throw new Error('The server answered ' + res.status + '.');
        const body = await res.text();
        if (body.length > MAX_FILE) throw new Error('The file is too big (more than ' + (MAX_FILE / 1024 / 1024) + ' MB).');
        return body;
    }
    // The file, and only the first link read (to show what an extension is before it is added)
    async function fetchPreview(url, options) {
        const href = checkLink(url);
        const body = await getText(href, options);
        const list = lines(body);
        if (!list.length) throw new Error('The file has no links.');
        const first = items().decode(list[0].code);
        if (first.error || first.kind !== 'extension') throw new Error('The first link of the file must be of kind "extension" (the name of the extension).');
        const errors = validateItem('extension', first.data);
        if (errors.length) throw new Error(errors[0]);
        return { url: href, text: body, meta: first.data, links: list.length };
    }
    // The whole extension; prefetched is what fetchPreview gave (so the file is not fetched twice)
    async function fetchExtension(url, options) {
        const opts = Object.assign({ onProgress: null, revalidate: false, prefetched: null }, options);
        const got = opts.prefetched && opts.prefetched.url === checkLink(url) ? opts.prefetched : await fetchPreview(url, opts);
        return readFile(got.url, got.text, opts.onProgress);
    }

    return { lines, validateItem, validateRecord, readFile, readFileSync, fetchPreview, fetchExtension, checkLink, useCodec, normalize };
});
