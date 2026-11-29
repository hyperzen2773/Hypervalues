// Results charts: an ideology map (every ideology placed by how its stances differ, with your position) and a category profile radar.
// Reads data.js + scoring.js (global HV). Call HVCharts.update(answers) after the results are drawn. Visual only.
var HVCharts = (function () {
    const NS = 'http://www.w3.org/2000/svg';
    let model = null;

    function el(name, attrs, parent) {
        const e = document.createElementNS(NS, name);
        Object.keys(attrs || {}).forEach(k => e.setAttribute(k, attrs[k]));
        if (parent) parent.appendChild(e);
        return e;
    }
    function titleOf(v) { return HV.nameOf(HV.categoryOf[v], v); }

    // PCA of the stance vectors of all ideologies (done once): coordinates in 2 dimensions + the values that define each axis end
    function buildModel() {
        if (model) return model;
        const labels = Array.from(new Set(Object.values(labelMapping)));
        const values = Object.keys(HV.categoryOf).filter(v => HV.categoryOf[v] !== 'social_change');
        const idx = {}; values.forEach((v, i) => idx[v] = i);
        const N = labels.length, V = values.length;
        const X = labels.map(l => {
            const row = new Float64Array(V);
            Object.values(HV.stancesByCategory(l)).flat().forEach(s => { if (s.value in idx) row[idx[s.value]] = s.stance; });
            return row;
        });
        const mean = new Float64Array(V);
        X.forEach(r => r.forEach((x, j) => mean[j] += x / N));
        X.forEach(r => { for (let j = 0; j < V; j++) r[j] -= mean[j]; });
        const G = X.map(a => X.map(b => { let s = 0; for (let j = 0; j < V; j++) s += a[j] * b[j]; return s; }));
        const comps = [];
        for (let c = 0; c < 2; c++) {
            let u = Array.from({ length: N }, (_, i) => Math.sin(i * 12.9898 + c * 78.233) + 1.5);
            let lambda = 0;
            for (let it = 0; it < 160; it++) {
                const w = G.map(row => { let s = 0; for (let j = 0; j < N; j++) s += row[j] * u[j]; return s; });
                lambda = Math.sqrt(w.reduce((s, x) => s + x * x, 0)) || 1;
                u = w.map(x => x / lambda);
            }
            const load = new Float64Array(V);
            X.forEach((r, i) => { for (let j = 0; j < V; j++) load[j] += r[j] * u[i]; });
            const big = load.reduce((b, x, j) => Math.abs(x) > Math.abs(load[b]) ? j : b, 0);
            const sign = load[big] >= 0 ? 1 : -1;     // fixed orientation: the strongest loading points positive
            comps.push({ coord: u.map(x => x * Math.sqrt(lambda) * sign), load: Array.from(load).map(x => x * sign) });
            for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) G[i][j] -= lambda * u[i] * u[j];   // remove this axis
        }
        const endNames = (load, dir) => values.map((v, j) => ({ v, x: load[j] * dir })).sort((a, b) => b.x - a.x).slice(0, 2).map(o => titleOf(o.v)).join(' · ');
        model = {
            labels, pos: labels.map((l, i) => [comps[0].coord[i], comps[1].coord[i]]),
            axes: comps.map(c => ({ plus: endNames(c.load, 1), minus: endNames(c.load, -1) }))
        };
        return model;
    }

    function addStyle() {
        if (document.getElementById('hv-charts-style')) return;
        const st = document.createElement('style'); st.id = 'hv-charts-style';
        st.textContent = `
        #hv-charts { width: 100%; display: none; flex-wrap: wrap; gap: 22px; justify-content: center; margin: 28px 0 8px; }
        #hv-charts .chart-card { flex: 1 1 520px; max-width: 700px; border: 1px solid var(--card-border); border-radius: 22px; padding: 16px 16px 10px;
            background: var(--card-bg); box-shadow: var(--soft-shadow); box-sizing: border-box; }
        #hv-charts h3 { margin: 4px 6px 2px; font-size: 1.15rem; letter-spacing: .4px; }
        #hv-charts .chart-note { margin: 0 6px 8px; font-size: .82rem; color: var(--text-dim); }
        #hv-charts svg { width: 100%; height: auto; display: block; overflow: visible; }
        #hv-charts text { font-family: 'Quicksand', sans-serif; fill: var(--text-dim); }
        #hv-charts .dot { transition: r .15s ease, opacity .15s ease; cursor: pointer; }
        #hv-charts .dot:hover { r: 7; opacity: 1; }
        #hv-tip { position: fixed; pointer-events: none; z-index: 10000; padding: 5px 10px; border-radius: 10px; font: 600 .85rem 'Quicksand', sans-serif;
            background: rgba(10,10,20,.92); color: #fff; border: 1px solid rgba(34,230,255,.5); display: none; }
        @keyframes hvPulse { 0%,100% { r: 9; opacity: .9 } 50% { r: 15; opacity: .25 } }
        #hv-charts .you-pulse { animation: hvPulse 2.2s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) { #hv-charts .you-pulse { animation: none; } }`;
        document.head.appendChild(st);
    }
    function tip() {
        let t = document.getElementById('hv-tip');
        if (!t) { t = document.createElement('div'); t.id = 'hv-tip'; document.body.appendChild(t); }
        return t;
    }
    function bindTip(node, text) {
        const t = tip();
        node.addEventListener('mousemove', e => { t.textContent = text; t.style.display = 'block'; t.style.left = (e.clientX + 14) + 'px'; t.style.top = (e.clientY + 14) + 'px'; });
        node.addEventListener('mouseleave', () => { t.style.display = 'none'; });
    }

    function mapChart(card, ranked, shown) {
        const m = buildModel();
        const W = 640, H = 460, pad = 46;
        const xs = m.pos.map(p => p[0]), ys = m.pos.map(p => p[1]);
        const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
        const sx = x => pad + (x - x0) / (x1 - x0) * (W - 2 * pad);
        const sy = y => H - pad - (y - y0) / (y1 - y0) * (H - 2 * pad);
        const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Map of all ideologies and your position' }, card);
        el('rect', { x: pad, y: pad, width: W - 2 * pad, height: H - 2 * pad, rx: 14, fill: 'none', stroke: 'rgba(120,140,255,.22)' }, svg);
        el('line', { x1: sx(0), y1: pad, x2: sx(0), y2: H - pad, stroke: 'rgba(120,140,255,.18)', 'stroke-dasharray': '4 5' }, svg);
        el('line', { x1: pad, y1: sy(0), x2: W - pad, y2: sy(0), stroke: 'rgba(120,140,255,.18)', 'stroke-dasharray': '4 5' }, svg);
        const lab = (x, y, anchor, text) => { const t = el('text', { x, y, 'text-anchor': anchor, 'font-size': 11 }, svg); t.textContent = text; };
        lab(W / 2, H - 14, 'middle', '← ' + m.axes[0].minus + '            ' + m.axes[0].plus + ' →');
        const yl = el('text', { transform: `translate(14 ${H / 2}) rotate(-90)`, 'text-anchor': 'middle', 'font-size': 11 }, svg);
        yl.textContent = '← ' + m.axes[1].minus + '            ' + m.axes[1].plus + ' →';
        const prob = {}; ranked.forEach(r => prob[r.label] = r.probability);
        const top = shown.slice(0, 3).map(r => r.label);
        m.labels.forEach((l, i) => {
            const c = (labelColors[l] || '#7a7a7a').slice(0, 7);
            const isTop = top.includes(l);
            const d = el('circle', { class: 'dot', cx: sx(m.pos[i][0]), cy: sy(m.pos[i][1]), r: isTop ? 6 : 4, fill: c, opacity: isTop ? 1 : .62, stroke: isTop ? '#fff' : 'none', 'stroke-width': 1.5 }, svg);
            bindTip(d, l + ' (' + HV.percent(prob[l] || 0) + ')');
            d.addEventListener('click', () => { location.href = `description.html?id=${encodeURIComponent(l)}&type=ideology&compare=1`; });
        });
        // your position: probability-weighted centre of the ideologies
        let px = 0, py = 0, ps = 0;
        m.labels.forEach((l, i) => { const p = prob[l] || 0; px += p * m.pos[i][0]; py += p * m.pos[i][1]; ps += p; });
        if (ps > 0) {
            const cx = sx(px / ps), cy = sy(py / ps);
            top.forEach(l => { const i = m.labels.indexOf(l); el('line', { x1: cx, y1: cy, x2: sx(m.pos[i][0]), y2: sy(m.pos[i][1]), stroke: '#22e6ff', 'stroke-opacity': .35, 'stroke-dasharray': '3 4' }, svg); });
            el('circle', { class: 'you-pulse', cx, cy, r: 10, fill: '#22e6ff' }, svg);
            el('circle', { cx, cy, r: 6, fill: '#fff', stroke: '#22e6ff', 'stroke-width': 3, style: 'filter: drop-shadow(0 0 6px #22e6ff)' }, svg);
            const t = el('text', { x: cx, y: cy + 26, 'text-anchor': 'middle', 'font-size': 13, 'font-weight': 700, style: 'fill:#22e6ff;paint-order:stroke;stroke:var(--bg-color);stroke-width:3px' }, svg); t.textContent = 'YOU';
            // names of the best matches, nudged apart so they do not overlap
            const placed = [];
            top.forEach(l => {
                const i = m.labels.indexOf(l); let x = sx(m.pos[i][0]), y = sy(m.pos[i][1]) - 11;
                for (let tries = 0; tries < 12 && placed.some(p => Math.abs(p[0] - x) < 90 && Math.abs(p[1] - y) < 13); tries++) y -= 13;
                placed.push([x, y]);
                const tx = el('text', { x: Math.max(70, Math.min(W - 70, x)), y, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700, style: 'fill: var(--text-primary);paint-order:stroke;stroke:var(--bg-color);stroke-width:3px' }, svg); tx.textContent = l;
            });
        }
    }

    // Which political families your answers point to: the probability of each group of ideologies (ideologyGroups), as a radar
    function families(ranked) {
        const groups = Object.keys(ideologyGroups);
        const share = {}; groups.forEach(g => share[g] = 0);
        const groupOf = {};
        groups.forEach(g => (Array.isArray(ideologyGroups[g]) ? ideologyGroups[g] : Object.keys(ideologyGroups[g])).forEach(l => { if (!(l in groupOf)) groupOf[l] = g; }));
        ranked.forEach(r => { if (groupOf[r.label]) share[groupOf[r.label]] += r.probability; });
        return { groups, share };
    }
    function radarChart(card, ranked) {
        const { groups, share } = families(ranked);
        const max = Math.max(...groups.map(g => share[g])) || 1;
        const S = 560, cx = S / 2, cy = S / 2 + 4, R = 175;
        const svg = el('svg', { viewBox: `0 0 ${S} ${S + 10}`, role: 'img', 'aria-label': 'Political families your answers point to' }, card);
        const ang = i => -Math.PI / 2 + i * 2 * Math.PI / groups.length;
        const pt = (i, r) => [cx + Math.cos(ang(i)) * r, cy + Math.sin(ang(i)) * r];
        [0.25, 0.5, 0.75, 1].forEach(f => el('polygon', { points: groups.map((_, i) => pt(i, R * f).join(',')).join(' '), fill: 'none', stroke: 'rgba(120,140,255,.2)' }, svg));
        const rad = g => R * Math.pow(share[g] / max, 0.3);     // compressed so that smaller families stay visible (hover shows the real share)
        groups.forEach((g, i) => {
            const [x, y] = pt(i, R); el('line', { x1: cx, y1: cy, x2: x, y2: y, stroke: 'rgba(120,140,255,.16)' }, svg);
            const [lx, ly] = pt(i, R + 14);
            const t = el('text', { x: lx, y: ly + 4, 'text-anchor': Math.abs(lx - cx) < 10 ? 'middle' : lx > cx ? 'start' : 'end', 'font-size': 11, style: share[g] / max > 0.5 ? 'fill: var(--text-primary);font-weight:700' : '' }, svg);
            t.textContent = g;
        });
        el('polygon', { points: groups.map((g, i) => pt(i, rad(g)).join(',')).join(' '), fill: 'rgba(34,230,255,.18)', stroke: '#22e6ff', 'stroke-width': 2.5, style: 'filter: drop-shadow(0 0 8px rgba(34,230,255,.7))' }, svg);
        groups.forEach((g, i) => {
            const [x, y] = pt(i, rad(g));
            const d = el('circle', { class: 'dot', cx: x, cy: y, r: 4.5, fill: '#22e6ff' }, svg);
            bindTip(d, g + ': ' + HV.percent(share[g]));
        });
    }

    // the ideology colour, lightened so that dark ones stay readable on the dark background
    function labelColor(l) {
        const h = (labelColors[l] || '#7a7a7a').slice(1, 7), mix = c => Math.round(parseInt(c, 16) * 0.6 + 255 * 0.4);
        return '#' + [h.slice(0, 2), h.slice(2, 4), h.slice(4, 6)].map(c => mix(c).toString(16).padStart(2, '0')).join('');
    }
    function link(l) { return `description.html?id=${encodeURIComponent(l)}&type=ideology&compare=1`; }

    // Top 10 matches as glowing bars
    function barsChart(card, ranked) {
        const rows = ranked.slice(0, 10);
        const W = 640, rowH = 34, H = rows.length * rowH + 10, left = 210, right = 70;
        const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Top 10 matching ideologies' }, card);
        const max = Math.max(...rows.map(r => r.probability)) || 1;
        rows.forEach((r, i) => {
            const y = 6 + i * rowH, w = Math.max(3, (W - left - right) * r.probability / max), c = labelColor(r.label);
            const a = el('a', { href: link(r.label) }, svg);
            const t = el('text', { x: left - 10, y: y + 18, 'text-anchor': 'end', 'font-size': 13, 'font-weight': i === 0 ? 700 : 500, style: 'fill: var(--text-primary)' }, a);
            t.textContent = (i + 1) + '. ' + (r.label.length > 26 ? r.label.slice(0, 25) + '…' : r.label);
            el('rect', { x: left, y: y + 3, width: W - left - right, height: 20, rx: 10, fill: 'rgba(120,140,255,.08)' }, a);
            const bar = el('rect', { x: left, y: y + 3, width: w, height: 20, rx: 10, fill: c, style: `filter: drop-shadow(0 0 6px ${c})` }, a);
            const p = el('text', { x: left + w + 8, y: y + 18, 'font-size': 12, 'font-weight': 700 }, a);
            p.textContent = HV.percent(r.probability);
            bindTip(bar, r.label + ' (' + HV.percent(r.probability) + ')');
        });
    }

    // Values you share with (or differ on from) an ideology: your agreement times the ideology's stance, for the values you answered
    function compareRows(label, answers) {
        const rows = [];
        Object.values(HV.stancesByCategory(label)).flat().forEach(s => {
            const cat = HV.categoryOf[s.value], list = answers[cat], entry = list && list.find(a => a.value === s.value);
            if (!entry) return;
            rows.push({ value: s.value, cat, score: Math.max(-1, Math.min(1, (Number(entry.agree) || 0) * s.stance)) });
        });
        // values the ideology does not list: use the model's estimate of its stance, marked as estimated
        try {
            const listed = new Set(rows.map(r => r.value));
            HV.guessedValues(label, Infinity).forEach(g => {
                if (listed.has(g.value)) return;
                const cat = HV.categoryOf[g.value], list = answers[cat], entry = list && list.find(a => a.value === g.value);
                if (!entry || Math.abs(g.net) < 0.3) return;
                rows.push({ value: g.value, cat, est: true, score: Math.max(-1, Math.min(1, (Number(entry.agree) || 0) * g.net)) });
            });
        } catch (e) { /* estimates are optional */ }
        return rows;
    }
    function rowList(parent, rows, good) {
        const ul = document.createElement('div'); ul.style.cssText = 'display:flex;flex-direction:column;gap:6px;flex:1 1 220px;min-width:0';
        const h = document.createElement('div'); h.textContent = good ? 'You agree on' : 'You clash on';
        h.style.cssText = `font-weight:700;font-size:.9rem;color:${good ? '#34d399' : '#fb7185'}`; ul.appendChild(h);
        if (!rows.length) { const n = document.createElement('div'); n.textContent = good ? 'No shared values found' : 'No clashes found'; n.style.cssText = 'color:var(--text-dim);font-size:.85rem'; ul.appendChild(n); }
        rows.forEach(r => {
            const d = document.createElement('div'); d.style.cssText = 'display:flex;align-items:center;gap:8px;font-size:.88rem';
            const img = document.createElement('img'); img.src = `icons/${r.cat}/${r.value}.svg`; img.alt = ''; img.style.cssText = 'width:26px;height:26px;border-radius:50%;flex:none';
            img.onerror = () => { img.style.visibility = 'hidden'; };
            const n = document.createElement('span'); n.textContent = (r.est ? '~ ' : '') + titleOf(r.value); n.style.cssText = 'flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap'; n.title = n.textContent;
            const sc = document.createElement('span'); sc.textContent = HV.signed(r.score); sc.style.cssText = `font-weight:700;color:${good ? '#34d399' : '#fb7185'}`;
            if (r.est) d.style.opacity = '.7';
            d.append(img, n, sc); ul.appendChild(d);
        });
        parent.appendChild(ul);
    }
    function compareCard(card, label, answers, intro) {
        const head = document.createElement('div'); head.style.cssText = 'margin:2px 6px 10px;font-weight:700;font-size:1.05rem';
        const a = document.createElement('a'); a.href = link(label); a.textContent = label; a.style.cssText = `color:${labelColor(label)};text-decoration:none;text-shadow:0 0 12px ${labelColor(label)}66`;
        head.append(intro, a); card.appendChild(head);
        const rows = compareRows(label, answers);
        const wrap = document.createElement('div'); wrap.style.cssText = 'display:flex;gap:18px;flex-wrap:wrap;padding:0 6px 8px';
        rowList(wrap, rows.filter(r => r.score > (r.est ? 0.3 : 0)).sort((x, y) => (x.est - y.est) || y.score - x.score).slice(0, 5), true);
        rowList(wrap, rows.filter(r => r.score < (r.est ? -0.3 : 0)).sort((x, y) => (x.est - y.est) || x.score - y.score).slice(0, 5), false);
        card.appendChild(wrap);
    }

    function m0() { return buildModel(); }

    function update(answers) {
        addStyle();
        let box = document.getElementById('hv-charts');
        if (!box) return;
        box.innerHTML = '';
        const touched = Object.keys(answers || {}).some(c => answers[c] && answers[c].length);
        box.style.display = touched ? 'flex' : 'none';
        if (!touched) return;
        let ranked;
        let shown;
        try { ranked = HV.rankIdeologies(answers); shown = HV.closestIdeologies(answers, null, 10); if (!shown.length) shown = ranked.slice(0, 10); } catch (e) { box.style.display = 'none'; return; }
        const mk = (title, note) => {
            const card = document.createElement('div'); card.className = 'chart-card';
            card.innerHTML = `<h3>${title}</h3><p class="chart-note">${note}</p>`; box.appendChild(card); return card;
        };
        try { mapChart(mk('Ideology map', 'Each dot is an ideology; ones close together hold similar values. The glowing dot is you, placed among the ideologies that fit your answers best. Hover or click a dot.'), ranked, shown); } catch (e) { console.error(e); }
        try { radarChart(mk('Your political family', 'How strongly your answers point to each family of ideologies (the combined match chance of all ideologies in it). The biggest spike is where you fit best.'), ranked); } catch (e) { console.error(e); }
        try { barsChart(mk('Top 10 matches', 'How likely each ideology is to fit your answers, the same ranking as your result above. Click a bar to open it.'), shown); } catch (e) { console.error(e); }
        try { compareCard(mk('You vs your best match', 'Values you answered where you and your closest ideology agree and clash. Values the ideology does not list are estimated from similar ideologies and marked with ~.'), shown[0].label, answers, 'Closest: '); } catch (e) { console.error(e); }
        try {
            // the ideology whose stances you disagree with most on average (needs at least 3 values in common)
            let far = null, worst = 1;
            m0().labels.forEach(l => {
                const rows = compareRows(l, answers); if (rows.length < 3) return;
                const avg = rows.reduce((t, r) => t + r.score, 0) / rows.length;
                if (avg < worst) { worst = avg; far = l; }
            });
            if (!far) far = ranked[ranked.length - 1].label;
            compareCard(mk('Your opposite', 'The ideology whose stances you disagree with most on average, among those sharing at least 3 of your values.'), far, answers, 'Furthest: ');
        } catch (e) { console.error(e); }
    }
    return { update, model: buildModel, families };
})();
