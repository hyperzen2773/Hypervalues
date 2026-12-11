// The data of the site: values, ideologies, categories and questions. The site has none of its own. It comes from
// extensions: a file of links (see EXTENSIONS.md, link_items.js and hvext.js) that a person chose on extensions.html. Each
// link holds an item (a value, an ideology, a picture ...); the items of each chosen extension are kept in this browser
// (IndexedDB, which has room for a lot); this file puts them together and fills the tables the other scripts use (the
// names are the ones the site has always had).
//
// Reading IndexedDB takes a moment, so a page does not load its scripts at once: it calls HVData.boot([ ...scripts ]),
// which waits for the data, then loads the scripts in order. (The tools set HV_INPUT, a list of extensions as kept, and
// get the tables at once.)
//
// Putting extensions together (the ids are the ids of the files; nothing is added to them):
//  - A category with the same id in two extensions is one category with the values of both; its title is the first one.
//  - Two different links for one value id, or for one ideology name, are a conflict. The first extension in the person's
//    order wins until the person decides on the Extensions page: use one of them, or keep both (the second one gets
//    a new id or name, and its own ideologies and questions go on pointing at it).
//  - The same link in two extensions is one item.
//  - If more than one extension has questions for a category, the quiz of that category starts by asking which set of
//    questions to answer.
const HVData = (function () {
    const SELECTED_KEY = 'hvExtensions';      // [{ url }] in the order the person chose
    const DECISIONS_KEY = 'hvConflicts';      // { "value:id": { use: url } | { both: true } }
    const DB_NAME = 'hypervalues-data';
    const STORE = 'extensions';
    const OPEN_PAGES = /(?:^|\/)(?:extensions|index|changelog|Instruction)\.html?$/;
    const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

    // ---- what is chosen (small, so it is in localStorage) and what is decided about conflicts
    function readLocal(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }
    function writeLocal(key, value) {
        try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value); return true; } catch (e) { return false; }
    }
    function selected() {
        try {
            const list = JSON.parse(readLocal(SELECTED_KEY) || '[]');
            return Array.isArray(list) ? list.filter(x => x && typeof x.url === 'string') : [];
        } catch (e) { return []; }
    }
    function setSelected(list) { return writeLocal(SELECTED_KEY, JSON.stringify(list)); }
    function decisions() {
        try { const d = JSON.parse(readLocal(DECISIONS_KEY) || '{}'); return d && typeof d === 'object' && !Array.isArray(d) ? d : {}; } catch (e) { return {}; }
    }
    function setDecision(key, decision) {
        const all = decisions();
        if (decision === null) delete all[key]; else all[key] = decision;
        return writeLocal(DECISIONS_KEY, JSON.stringify(all));
    }

    // ---- the links the person unticked (everything else of a chosen file is used)
    const OFF_KEY = 'hvOff';
    function off() { try { const a = JSON.parse(readLocal(OFF_KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
    function setOff(codes) { return writeLocal(OFF_KEY, JSON.stringify(codes)); }
    // a link is remembered by this short key, which the index of a file of links gives too
    function keyOf(code) {
        let h = 2166136261;
        for (let i = 0; i < code.length; i++) h = Math.imul(h ^ code.charCodeAt(i), 16777619);
        return (h >>> 0).toString(36) + '-' + code.length.toString(36);
    }
    const labelOf = d => d.name || d.title || (d.ideology && d.value && d.ideology + ' / ' + d.value) || d.ideology || (typeof d.value === 'string' && d.value) || (d.question && d.question.text) || d.category || 'Group order';
    // the lines of the details window; the index writes the same ones
    function namesOf(entries) {
        const names = Object.create(null);
        entries.forEach(e => { if (e.kind === 'category') names[e.data.id] = e.data.title; if (e.kind === 'value') names[e.data.id] = e.data.name; });
        return names;
    }
    function detailOf(data, names) {
        const plain = ['definition', 'description', 'text', 'ideologies'], labels = { category: 'Category', group: 'Group', source: 'Source', value: 'Value', ideology: 'Ideology' };
        const walk = (v, k, top) => {
            if (v === null || v === undefined || v === '') return [];
            if (typeof v === 'object') return Object.keys(v).filter(n => !['id', 'next', 'icon', 'svg', 'color'].includes(n) && !(top && (n === 'name' || n === 'title')))
                .reduce((all, n) => all.concat(walk(v[n], Array.isArray(v) ? k : n, false)), []);
            const shown = typeof v === 'number' && v > 0 ? '+' + v : String((names && names[v]) || v);
            return [plain.includes(k) || k === 'name' || k === 'title' ? shown : (labels[k] || (names && names[k]) || k) + ': ' + shown];
        };
        return walk(data, '', true);
    }
    // the records without those links; a category stays while a value that is used is in it
    function without(records, codes) {
        const gone = new Set(codes), needed = new Set();
        records.forEach(r => (r.entries || []).forEach(e => { if (e.kind === 'value' && !gone.has(keyOf(e.code))) needed.add(e.data.category); }));
        return records.map(r => Object.assign({}, r, { entries: (r.entries || []).filter(e => !gone.has(keyOf(e.code)) || (e.kind === 'category' && needed.has(e.data.id))) }));
    }

    // ---- the files of each extension (large, so they are in IndexedDB)
    function openDb() {
        return new Promise((resolve, reject) => {
            if (typeof indexedDB === 'undefined') { reject(new Error('This browser has no IndexedDB.')); return; }
            const request = indexedDB.open(DB_NAME, 1);
            request.onupgradeneeded = () => { request.result.createObjectStore(STORE, { keyPath: 'url' }); };
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error || new Error('IndexedDB could not be opened.'));
        });
    }
    function run(mode, work) {
        return openDb().then(db => new Promise((resolve, reject) => {
            const tx = db.transaction(STORE, mode);
            let result;
            try { result = work(tx.objectStore(STORE)); } catch (e) { reject(e); return; }
            tx.oncomplete = () => { db.close(); resolve(result && 'result' in result ? result.result : undefined); };
            tx.onerror = () => { db.close(); reject(tx.error || new Error('IndexedDB failed.')); };
            tx.onabort = () => { db.close(); reject(tx.error || new Error('IndexedDB was stopped (is there room left?).')); };
        }));
    }
    const getRecord = url => run('readonly', store => store.get(url));
    const putRecord = record => run('readwrite', store => { store.put(record); });
    const deleteRecord = url => run('readwrite', store => { store.delete(url); });

    // ---- putting extensions together
    // records: [{ url, meta, entries: [ { kind, data, code } ], failed }] in the order of the person's list; decided: the
    // person's decisions about conflicts. An entry is what one link holds (see link_items.js).
    const svgUri = svg => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    const nameOf = record => (record.meta && record.meta.name) || record.url;
    const entriesOf = (record, kind) => (record.entries || []).filter(e => e.kind === kind);
    // what a link of another extension says about a value id (a value kept twice has a new id in the second extension)
    const mapRef = (c, record, id) => (c.remap[record.url] && own(c.remap[record.url], id)) ? c.remap[record.url][id] : id;

    // 1. the definitions of each value id and each ideology name, from every extension (the same link in two extensions is one item)
    function collectDefinitions(c) {
        const seen = {};
        const firstUse = e => { const key = e.kind + ' ' + e.code; if (seen[key]) return false; seen[key] = true; return true; };
        c.records.forEach(record => {
            entriesOf(record, 'value').forEach(e => { if (firstUse(e)) (c.defs.value[e.data.id] = c.defs.value[e.data.id] || []).push({ record, code: e.code, data: e.data }); });
            entriesOf(record, 'ideology').forEach(e => { if (firstUse(e)) (c.defs.ideology[e.data.name] = c.defs.ideology[e.data.name] || []).push({ record, code: e.code, data: e.data }); });
        });
    }
    // 2. what is kept of each: the winner, or all of them (the later ones renamed)
    function decideConflicts(c) {
        const { t, decided, chosen } = c;
        const decide = (kind, key, list, rename) => {
            const decision = decided[kind + ':' + key];
            if (list.length > 1) t.conflicts.push({ kind, key, decided: !!decision, decision: decision || null,
                options: list.map(x => ({ url: x.record.url, extension: nameOf(x.record), code: x.code, name: x.data.name, definition: x.data.definition || '' })) });
            if (list.length === 1) { chosen[kind].push(list[0]); return; }
            if (decision && decision.both) list.forEach((x, n) => { chosen[kind].push(n === 0 ? x : Object.assign({}, x, { renamedTo: rename(x, n) })); });
            else if (decision && decision.use) chosen[kind].push(list.find(x => x.record.url === decision.use) || list[0]);
            else chosen[kind].push(list[0]);
        };
        Object.keys(c.defs.value).forEach(id => decide('value', id, c.defs.value[id], (x, n) => {
            const newId = id + '~' + (n + 1);
            (c.remap[x.record.url] = c.remap[x.record.url] || {})[id] = newId;
            return newId;
        }));
        Object.keys(c.defs.ideology).forEach(name => decide('ideology', name, c.defs.ideology[name], x => name + ' (' + nameOf(x.record) + ')'));
    }
    // the chosen ones, in the order of the extensions and of their lines
    function orderedChosen(c, kind) {
        const out = [];
        c.records.forEach(record => entriesOf(record, kind).forEach(e => { const pick = c.chosen[kind].find(x => x.code === e.code && x.record === record); if (pick && !out.includes(pick)) out.push(pick); }));
        c.chosen[kind].forEach(x => { if (!out.includes(x)) out.push(x); });
        return out;
    }
    // 3. categories
    function addCategories({ t, records }) {
        records.forEach(record => entriesOf(record, 'category').forEach(e => {
            if (!t.categories.includes(e.data.id)) { t.categories.push(e.data.id); t.categoryTitles[e.data.id] = e.data.title; t.resultsMapping[e.data.id] = {}; }
        }));
    }
    // 4. values, and their pictures
    function addValues(c) {
        const { t } = c;
        orderedChosen(c, 'value').forEach(x => {
            const d = x.data;
            if (!own(t.resultsMapping, d.category)) { t.warnings.push('The value "' + d.id + '" is in the category "' + d.category + '", which no chosen extension has.'); return; }
            const gid = x.renamedTo || d.id;
            c.valueIds.add(gid);
            t.valueOrigin[gid] = x.record.url;
            t.valueCodes[gid] = x.code;
            t.resultsMapping[d.category][gid] = x.renamedTo ? d.name + ' (' + nameOf(x.record) + ')' : d.name;
            if (typeof d.definition === 'string') t.descriptions[gid] = d.definition;
            if (typeof d.source === 'string') t.iconSources[gid] = d.source;
            const picture = entriesOf(x.record, 'icon').find(e => e.data.value === d.id);
            const svg = picture ? picture.data.svg : d.icon;
            if (svg) t.valueIcons[gid] = svgUri(svg);
            c.counts[x.record.url] = (c.counts[x.record.url] || 0) + 1;
        });
    }
    // 5. ideologies, and the stances that other links change
    function addIdeologies(c) {
        const { t } = c;
        c.ideologies = orderedChosen(c, 'ideology');
        c.ideologies.forEach(x => {
            const d = x.data;
            const label = x.renamedTo || d.name;
            c.labelOf.set(x, label);
            t.labelOrigin[label] = x.record.url;
            t.labelCodes[label] = x.code;
            const keys = Array.isArray(d.keys) && d.keys.length ? d.keys.map(key => key.split('|').map(part => mapRef(c, x.record, part)).join('|')) : ['custom:' + label];
            keys.forEach(key => { let k = key; while (own(t.labelMapping, k)) k += '+'; t.labelMapping[k] = label; });
            t.labelColors[label] = d.color;
            t.descriptions[label] = d.definition || '';
            const m = new Map();
            Object.keys(d.stances || {}).forEach(id => m.set(mapRef(c, x.record, id), d.stances[id]));
            c.stances.set(label, m);
            c.icounts[x.record.url] = (c.icounts[x.record.url] || 0) + 1;
        });
    }
    // a link of kind "stance" changes one stance of an ideology (by its name) in the extension it is in
    function applyStanceLinks(c) {
        const { ideologies } = c;
        c.records.forEach(record => entriesOf(record, 'stance').forEach(e => {
            const target = ideologies.find(x => x.data.name === e.data.ideology && (x.record === record || !ideologies.some(y => y.record === record && y.data.name === e.data.ideology)));
            if (!target) return;
            const m = c.stances.get(c.labelOf.get(target));
            const id = mapRef(c, record, e.data.value);
            if (e.data.score === 0) m.delete(id); else m.set(id, e.data.score);
        }));
        const stanceText = value => String(value).replace(/^(-?)0\./, '$1.');
        c.stances.forEach((m, label) => {
            c.t.ideologyScores[label] = Array.from(m.entries()).filter(([id, n]) => c.valueIds.has(id) && typeof n === 'number' && n !== 0).map(([id, n]) => id + ':' + stanceText(n)).join('|');
        });
    }
    // groups: the order of the lines, then what a link of kind "order" says
    function orderGroups(c) {
        const groupMembers = {};
        const groupNames = [];
        c.ideologies.forEach(x => {
            const g = x.data.group || 'Other';
            if (!groupMembers[g]) { groupMembers[g] = []; groupNames.push(g); }
            groupMembers[g].push(x);
        });
        const orders = [];
        c.records.forEach(record => entriesOf(record, 'order').forEach(e => orders.push(e.data)));
        const groupOrder = [];
        orders.forEach(o => o.groups.forEach(g => { if (groupNames.includes(g.name) && !groupOrder.includes(g.name)) groupOrder.push(g.name); }));
        groupOrder.concat(groupNames.filter(g => !groupOrder.includes(g))).forEach(g => {
            const members = groupMembers[g];
            const wanted = [];
            orders.forEach(o => o.groups.filter(x => x.name === g).forEach(x => x.ideologies.forEach(n => { if (!wanted.includes(n)) wanted.push(n); })));
            const sorted = [];
            wanted.forEach(n => members.forEach(m => { if (m.data.name === n && !sorted.includes(m)) sorted.push(m); }));
            members.forEach(m => { if (!sorted.includes(m)) sorted.push(m); });
            c.t.ideologyGroups[g] = sorted.map(m => c.labelOf.get(m));
        });
    }
    // 6. texts: of a value, an ideology, or another name
    function addDescriptions({ t, records }) {
        records.forEach(record => entriesOf(record, 'description').forEach(e => { t.descriptions[e.data.name] = e.data.text; }));
    }
    // 7. questions: the links of each category, in order; more than one set gets a first question that asks which to answer
    function questionSets(c) {
        const trees = {};
        c.records.forEach(record => {
            const perCat = {};
            (record.entries || []).forEach(e => {
                if (e.kind === 'questions') (perCat[e.data.category] = perCat[e.data.category] || []).push(...e.data.questions);
                if (e.kind === 'question') (perCat[e.data.category] = perCat[e.data.category] || []).push(e.data.question);
            });
            Object.keys(perCat).forEach(cat => { if (own(c.t.resultsMapping, cat) && perCat[cat].length) (trees[cat] = trees[cat] || []).push({ record, nodes: perCat[cat] }); });
        });
        return trees;
    }
    // the questions of one extension for a category, with ids that no value and no other question has
    function renamedNodes(c, set, used) {
        const rename = {};
        const isQuestion = q => Array.isArray(q.options);
        set.nodes.forEach(q => {
            if (!isQuestion(q)) return;
            let id = q.id, n = 2;
            while (used.has(id)) id = q.id + '~' + n++;
            used.add(id);
            rename[q.id] = id;
        });
        const nodes = set.nodes.map(q => {
            if (!isQuestion(q)) return { id: mapRef(c, set.record, q.id) };
            return Object.assign({}, q, { id: rename[q.id], options: q.options.map(o => Object.assign({}, o, { next: own(rename, o.next) ? rename[o.next] : mapRef(c, set.record, o.next) })) });
        });
        return { name: nameOf(set.record), nodes };
    }
    function buildQuestionTrees(c) {
        const { t, valueIds } = c;
        const trees = questionSets(c);
        Object.keys(trees).forEach(cat => {
            const used = new Set(valueIds);
            const sets = trees[cat].map(set => renamedNodes(c, set, used));
            let list;
            if (sets.length === 1) list = sets[0].nodes.slice();
            else list = [{ id: 'choose_set_' + cat, text: 'Which questions do you want to answer?', options: sets.map(s => ({ text: s.name, next: s.nodes[0].id })) }].concat(...sets.map(s => s.nodes));
            const ids = new Set(list.map(q => q.id));
            const leaves = [];
            list.forEach(q => (q.options || []).forEach(o => { if (!ids.has(o.next) && valueIds.has(o.next)) { ids.add(o.next); leaves.push({ id: o.next }); } }));
            t.questionTree[cat] = list.filter(q => !(q.options === undefined && !valueIds.has(q.id))).concat(leaves);
        });
    }
    // the list of extensions
    function listExtensions(c) {
        c.records.forEach(record => {
            const m = record.meta || {};
            c.t.extensions.push({ url: record.url, name: m.name || record.url, description: m.description || '', author: m.author || '', license: m.license || '', homepage: m.homepage || '',
                values: c.counts[record.url] || 0, ideologies: c.icounts[record.url] || 0, failed: (record.failed || []).length, local: /^local:/.test(record.url) });
        });
    }

    function merge(records, decided) {
        const c = {
            records, decided: decided || {},
            t: {
                categories: [], categoryTitles: {}, resultsMapping: {}, ideologyGroups: {}, labelMapping: {},
                labelColors: { 'No exact match': '#5C5C5C' }, descriptions: {}, ideologyScores: {}, iconSources: {},
                valueIcons: {}, questionTree: {}, valueOrigin: {}, labelOrigin: {}, valueCodes: {}, labelCodes: {}, extensions: [], conflicts: [], warnings: []
            },
            defs: { value: {}, ideology: {} },
            remap: {},                         // extension url -> { old value id: new id }
            chosen: { value: [], ideology: [] },
            valueIds: new Set(), counts: {},   // the ids of the values kept; how many of them each extension gave
            ideologies: [], labelOf: new Map(), stances: new Map(), icounts: {}   // stances: label -> Map(value id -> score)
        };
        collectDefinitions(c);
        decideConflicts(c);
        addCategories(c);
        addValues(c);
        addIdeologies(c);
        applyStanceLinks(c);
        orderGroups(c);
        addDescriptions(c);
        buildQuestionTrees(c);
        listExtensions(c);
        return c.t;
    }

    // ---- the tables the scripts use: the same objects for ever, filled when the data is there
    const tables = {
        categories: [], categoryTitles: {}, resultsMapping: {}, ideologyGroups: {}, labelMapping: {}, labelColors: {}, descriptions: {},
        ideologyScores: {}, iconSources: {}, valueIcons: {}, questionTree: {}, valueOrigin: {}, labelOrigin: {}, valueCodes: {}, labelCodes: {}, extensions: [], conflicts: [], warnings: []
    };
    function fill(result) {
        Object.keys(tables).forEach(name => {
            const target = tables[name];
            if (Array.isArray(target)) { target.length = 0; result[name].forEach(x => target.push(x)); }
            else { Object.keys(target).forEach(k => { delete target[k]; }); Object.keys(result[name]).forEach(k => { target[k] = result[name][k]; }); }
        });
    }

    const api = { namesOf, detailOf, keyOf, labelOf, svgUri, merge, without, off, setOff, selected, setSelected, decisions, setDecision, getRecord, putRecord, deleteRecord, tables, state: 'loading', missing: [], ready: null };

    // reads the chosen extensions and fills the tables
    function load() {
        const list = selected();
        return Promise.all(list.map(item => getRecord(item.url).then(record => ({ item, record }), () => ({ item, record: null })))).then(found => {
            const records = [], missing = [];
            found.forEach(({ item, record }) => { if (record) records.push(record); else missing.push(item); });
            fill(merge(without(records, off()), decisions()));
            api.missing = missing;
            api.state = records.length && !missing.length ? 'ok' : (missing.length ? 'missing' : 'none');
            return api.state;
        });
    }
    api.reload = load;

    if (typeof HV_INPUT !== 'undefined' && Array.isArray(HV_INPUT)) {
        fill(merge(HV_INPUT, typeof HV_DECISIONS !== 'undefined' ? HV_DECISIONS : {}));
        api.state = HV_INPUT.length ? 'ok' : 'none';
        api.ready = Promise.resolve(api.state);
    } else if (typeof indexedDB === 'undefined') {
        api.state = 'none';
        api.ready = Promise.resolve('none');
    } else api.ready = load().catch(() => { api.state = 'none'; return 'none'; });

    // A page loads its scripts through this. It waits for the data; a page that needs data and has none goes to the page
    // where extensions are chosen (and comes back after), and so does a link that names an extension ("?ext=link") that
    // this browser does not have yet.
    api.boot = function (scripts, done) {
        api.ready.then(state => {
            if (typeof window !== 'undefined' && typeof location !== 'undefined' && !OPEN_PAGES.test(location.pathname)) {
                const back = location.pathname.split('/').pop() + location.search + location.hash;
                let wanted = null;
                try { wanted = new URLSearchParams(location.search).get('ext'); } catch (e) { wanted = null; }
                if (wanted && !selected().some(item => item.url === wanted)) { location.replace('extensions.html?add=' + encodeURIComponent(wanted) + '&back=' + encodeURIComponent(back)); return; }
                if (state !== 'ok') { location.replace('extensions.html?back=' + encodeURIComponent(back)); return; }
            }
            let at = 0;
            const next = () => {
                if (at >= scripts.length) { if (done) done(); return; }
                const tag = document.createElement('script');
                tag.src = scripts[at++];
                tag.async = false;
                tag.onload = next;
                tag.onerror = () => { console.error('A script could not be loaded: ' + tag.src); next(); };
                document.body.appendChild(tag);
            };
            next();
        });
    };
    return api;
})();

const categories = HVData.tables.categories;
const categoryTitles = HVData.tables.categoryTitles;
const resultsMapping = HVData.tables.resultsMapping;
const ideologyGroups = HVData.tables.ideologyGroups;
const labelMapping = HVData.tables.labelMapping;
const labelColors = HVData.tables.labelColors;
const descriptions = HVData.tables.descriptions;
const ideologyScores = HVData.tables.ideologyScores;
const iconSources = HVData.tables.iconSources;
// the picture of each value (an address a picture can be loaded from), the questions of each category, and where each
// value and ideology comes from (the link of the extension)
const valueIcons = HVData.tables.valueIcons;
const questionTree = HVData.tables.questionTree;
const valueOrigin = HVData.tables.valueOrigin;
const labelOrigin = HVData.tables.labelOrigin;
// the link of each value and each ideology (what link.html opens)
const valueCodes = HVData.tables.valueCodes;
const labelCodes = HVData.tables.labelCodes;
const HV_EXTENSIONS = HVData.tables.extensions;
