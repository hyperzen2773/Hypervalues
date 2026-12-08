(function () {
    let savedTheme = 'dark';
    try { savedTheme = localStorage.getItem('nv_theme') || 'dark'; } catch (e) { /* storage is blocked: the dark look */ }
    document.documentElement.setAttribute('data-theme', savedTheme);
})();

function toggleTheme() {
    const currentTheme = document.documentElement.getAttribute('data-theme') || 'dark';
    const newTheme = currentTheme === 'light' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', newTheme);
    try { localStorage.setItem('nv_theme', newTheme); } catch (e) { /* the choice lasts until the page is closed */ }
    document.querySelectorAll('[data-ink]').forEach(node => { node.style.color = hvInk(node.dataset.ink); });
    document.querySelectorAll('[data-pill]').forEach(node => { node.style.setProperty('--pill-text', hvReadable(node.dataset.pill)); });
}

// A search box above a list: items are the elements to show or hide (each with its name in data-find), groups the
// sections that hold them (a section with nothing left is hidden too). Says so when nothing is found.
function hvAddSearch(before, items, groups) {
    const field = document.createElement('input');
    field.type = 'search';
    field.placeholder = 'Search';
    field.className = 'hv-input hv-search';
    field.setAttribute('aria-label', 'Search');
    const none = document.createElement('p');
    none.className = 'hv-caption';
    none.textContent = 'Nothing found.';
    none.style.display = 'none';
    before.parentNode.insertBefore(field, before);
    before.parentNode.insertBefore(none, before);
    field.oninput = () => {
        const query = field.value.trim().toLowerCase();
        let shown = 0;
        items.forEach(item => {
            const match = !query || (item.dataset.find || '').indexOf(query) >= 0;
            item.style.display = match ? '' : 'none';
            if (match) shown++;
        });
        groups.forEach(group => { group.style.display = items.some(item => group.contains(item) && item.style.display !== 'none') ? '' : 'none'; });
        none.style.display = shown ? 'none' : '';
    };
    return field;
}

// Black or white writing for a colored background, whichever has the better contrast. The color is #rgb, #rrggbb or
// #rrggbbaa (also #rgba); one with some transparency is seen over the color of the page.
function hvInk(color) {
    const m = /^#([0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{4}|[0-9a-f]{3})$/i.exec(String(color || '').trim());
    if (!m) return '#ffffff';
    let hex = m[1];
    if (hex.length <= 4) hex = hex.replace(/./g, c => c + c);
    const channel = at => parseInt(hex.substr(at, 2), 16);
    const alpha = hex.length === 8 ? channel(6) / 255 : 1;
    let page = [24, 24, 27];
    try {
        const found = /^#([0-9a-f]{6})$/i.exec(getComputedStyle(document.documentElement).getPropertyValue('--bg-color').trim());
        if (found) page = [0, 2, 4].map(at => parseInt(found[1].substr(at, 2), 16));
    } catch (e) { /* the dark page */ }
    const linear = value => { const v = value / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    const seen = [0, 2, 4].map((at, k) => alpha * channel(at) + (1 - alpha) * page[k]);
    const light = 0.2126 * linear(seen[0]) + 0.7152 * linear(seen[1]) + 0.0722 * linear(seen[2]);
    return (light + 0.05) / 0.05 > 1.05 / (light + 0.05) ? '#000000' : '#ffffff';
}

// The color of an ideology as writing on the page: mixed toward the writing of the page (white on the dark page, black on
// the light one) just far enough to be read (4.5 : 1), so that a color keeps its look when it is bright enough already.
function hvReadable(color) {
    const m = /^#([0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{4}|[0-9a-f]{3})$/i.exec(String(color || '').trim());
    if (!m) return color;
    let hex = m[1];
    if (hex.length <= 4) hex = hex.replace(/./g, c => c + c);
    const rgb = [0, 2, 4].map(at => parseInt(hex.substr(at, 2), 16));
    let page = [24, 24, 27];
    try {
        const found = /^#([0-9a-f]{6})$/i.exec(getComputedStyle(document.documentElement).getPropertyValue('--bg-color').trim());
        if (found) page = [0, 2, 4].map(at => parseInt(found[1].substr(at, 2), 16));
    } catch (e) { /* the dark page */ }
    const linear = value => { const v = value / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    const light = c => 0.2126 * linear(c[0]) + 0.7152 * linear(c[1]) + 0.0722 * linear(c[2]);
    const away = light(page) < 0.5 ? 255 : 0;
    const hexOf = c => '#' + c.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
    for (let step = 0; step <= 20; step++) {
        const mixed = rgb.map(v => v + (away - v) * step / 20);
        const a = light(mixed) + 0.05, b = light(page) + 0.05;
        if ((Math.max(a, b) / Math.min(a, b)) >= 4.5) return hexOf(mixed);
    }
    return hexOf([away, away, away]);
}

// The pill of an ideology: its color is the border, and the writing is the same color made readable (again when the theme changes)
function hvPaintPill(node, color) {
    node.dataset.pill = color;
    node.style.setProperty('--pill-color', color);
    node.style.setProperty('--pill-text', hvReadable(color));
}

// Writes on a node in the ink that suits the color behind it, and remembers the color: a transparent color looks
// different over the light and the dark page, so the ink is chosen again when the theme changes.
function hvPaintInk(node, color) {
    node.dataset.ink = color || '';
    node.style.color = hvInk(color);
}

window.addEventListener('DOMContentLoaded', () => {
    if (!document.querySelector('.theme-toggle-corner')) {
        const toggleBtn = document.createElement('button');
        toggleBtn.className = 'theme-toggle-corner';
        toggleBtn.setAttribute('onclick', 'toggleTheme()');
        toggleBtn.setAttribute('aria-label', 'Toggle light/dark mode');
        toggleBtn.innerHTML = `
            <svg width="80" height="80" viewBox="0 0 250 250" aria-hidden="true">
                <path d="M0,0 L250,250 L250,0 Z"></path>
                <!-- Sun Icon (visible in dark mode) -->
                <g class="icon-sun" transform="translate(142, 52) scale(2.2)">
                    <circle cx="12" cy="12" r="4"></circle>
                    <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"></path>
                </g>
                <!-- Moon Icon (visible in light mode) -->
                <g class="icon-moon" transform="translate(142, 52) scale(2.2)">
                    <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"></path>
                </g>
            </svg>
        `;
        document.body.prepend(toggleBtn);
    }
});

// Keyboard: a link that skips to the page (shown only when focused), and in the quiz 1-9 pick an answer and
// Backspace or the left arrow go back
window.addEventListener('DOMContentLoaded', () => {
    const main = document.querySelector('.main-container');
    // the page is the main part of the document, for screen readers and for the link that skips to it
    if (main) { if (!main.getAttribute('role')) main.setAttribute('role', 'main'); if (!main.id) main.id = 'main-content'; }
    if (main && !document.querySelector('.hv-skip')) {
        const skip = document.createElement('a');
        skip.className = 'hv-skip';
        skip.href = '#' + main.id;
        skip.textContent = 'Skip';
        skip.onclick = event => { event.preventDefault(); main.setAttribute('tabindex', '-1'); main.focus(); };
        document.body.prepend(skip);
    }
});
window.addEventListener('keydown', event => {
    const buttons = document.getElementById('buttons');
    if (!buttons || !document.getElementById('question') || event.ctrlKey || event.metaKey || event.altKey) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test((event.target && event.target.tagName) || '')) return;
    const list = buttons.querySelectorAll('button');
    if (!list.length) return;
    if (/^[1-9]$/.test(event.key) && list[Number(event.key) - 1] && list.length > Number(event.key)) list[Number(event.key) - 1].click();
    else if (event.key === 'Backspace' || event.key === 'ArrowLeft') { event.preventDefault(); list[list.length - 1].click(); }
});

// the page is scrolled: the strip of icons sticks at the top and must keep clear of the corner of the theme button
(function () {
    let state = false;
    const check = () => { const now = window.scrollY > 24; if (now !== state) { state = now; document.body.classList.toggle('hv-scrolled', now); } };
    window.addEventListener('scroll', check, { passive: true });
    window.addEventListener('DOMContentLoaded', check);
})();
