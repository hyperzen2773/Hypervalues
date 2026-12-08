// A small imitation of the parts of a browser that the pages of the site use, enough to run their scripts in Node and look at
// what they build (check_ui.js). It is not a browser: layout, events that bubble, and anything that paints do not exist.
//
//   const page = require('./fake_dom').openPage({ html: 'quiz.html', search: '?cat=economics', store: {...} });
//   await page.run();            // loads the scripts the page loads, in order, and lets what they started finish
//   page.byId('question').textContent;  page.navigations;  page.store;
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const root = path.join(__dirname, '..');
const flat = value => String(value === undefined || value === null ? '' : value);

// ----- a selector: "tag#id.class[attr=value]", several separated by commas, with descendants (space) and children (>)
function parseCompound(text) {
    const wanted = { tag: null, id: null, classes: [], attrs: [] };
    const re = /([#.]?)([\w-]+)|\[([\w-]+)(?:=["']?([^\]"']*)["']?)?\]|\*/g;
    let m;
    while ((m = re.exec(text))) {
        if (m[3]) wanted.attrs.push([m[3], m[4]]);
        else if (m[1] === '#') wanted.id = m[2];
        else if (m[1] === '.') wanted.classes.push(m[2]);
        else if (m[2]) wanted.tag = m[2].toLowerCase();
    }
    return wanted;
}
function matchesCompound(el, wanted) {
    if (wanted.tag && el.tagName.toLowerCase() !== wanted.tag) return false;
    if (wanted.id && el.id !== wanted.id) return false;
    if (wanted.classes.some(c => !el.classList.contains(c))) return false;
    return wanted.attrs.every(([name, value]) => el.hasAttribute(name) && (value === undefined || el.getAttribute(name) === value));
}
function matchesSelector(el, selector) {
    return selector.split(',').some(part => {
        const pieces = part.trim().replace(/\s*>\s*/g, ' > ').split(/\s+/).filter(Boolean);
        const wanted = [];
        for (let i = 0; i < pieces.length; i++) wanted.push(pieces[i] === '>' ? '>' : parseCompound(pieces[i]));
        let node = el;
        let at = wanted.length - 1;
        if (!matchesCompound(node, wanted[at])) return false;
        while (--at >= 0) {
            if (wanted[at] === '>') {
                at--;
                node = node.parentNode;
                if (!node || !matchesCompound(node, wanted[at])) return false;
            } else {
                node = node.parentNode;
                while (node && !matchesCompound(node, wanted[at])) node = node.parentNode;
                if (!node) return false;
            }
        }
        return true;
    });
}

class FakeElement {
    constructor(doc, tag) {
        this.ownerDocument = doc;
        this.tagName = String(tag).toUpperCase();
        this.childNodes = [];
        this.parentNode = null;
        this.attributes = {};
        this.style = new Proxy({ setProperty(name, value) { this[name] = value; }, removeProperty(name) { delete this[name]; } }, {});
        this.dataset = {};
        this.listeners = {};
        this._text = null;
        this.value = '';
        this.checked = false;
        this.disabled = false;
        const self = this;
        this.classList = {
            add: (...names) => { const set = self._classes(); names.forEach(n => set.add(n)); self.className = [...set].join(' '); },
            remove: (...names) => { const set = self._classes(); names.forEach(n => set.delete(n)); self.className = [...set].join(' '); },
            toggle: (name, force) => { const has = self._classes().has(name); const on = force === undefined ? !has : !!force; self.classList[on ? 'add' : 'remove'](name); return on; },
            contains: name => self._classes().has(name)
        };
        this.className = '';
    }
    _classes() { return new Set(flat(this.className).split(/\s+/).filter(Boolean)); }
    get id() { return this.attributes.id || ''; }
    set id(v) { this.attributes.id = flat(v); }
    get children() { return this.childNodes.filter(n => n.nodeType === 1); }
    get firstChild() { return this.childNodes[0] || null; }
    get lastChild() { return this.childNodes[this.childNodes.length - 1] || null; }
    get nextSibling() { const list = this.parentNode ? this.parentNode.childNodes : []; return list[list.indexOf(this) + 1] || null; }
    get nodeType() { return 1; }
    get textContent() { return this._text !== null ? this._text : this.childNodes.map(n => (n.nodeType === 3 ? n.data : n.textContent)).join(''); }
    set textContent(v) { this.childNodes.forEach(n => { n.parentNode = null; }); this.childNodes = []; this._text = flat(v); }
    get innerText() { return this.textContent; }
    set innerText(v) { this.textContent = v; }
    get innerHTML() { return this.childNodes.map(n => (n.nodeType === 3 ? n.data : n.outerHTML)).join(''); }
    set innerHTML(v) {
        this.childNodes.forEach(n => { n.parentNode = null; }); this.childNodes = []; this._text = null;
        parseFragment(this, flat(v));
    }
    get outerHTML() {
        const attrs = Object.keys(this.attributes).map(k => ' ' + k + '="' + this.attributes[k] + '"').join('') + (this.className ? ' class="' + this.className + '"' : '');
        const tag = this.tagName.toLowerCase();
        return '<' + tag + attrs + '>' + this.innerHTML + '</' + tag + '>';
    }
    appendChild(child) {
        if (child.nodeType === 11) { child.childNodes.slice().forEach(c => this.appendChild(c)); return child; }
        if (child.parentNode) child.parentNode.removeChild(child);
        this._text = null;
        child.parentNode = this; this.childNodes.push(child); return child;
    }
    append(...items) { items.forEach(x => this.appendChild(typeof x === 'string' ? this.ownerDocument.createTextNode(x) : x)); }
    prepend(...items) { items.reverse().forEach(x => this.insertBefore(typeof x === 'string' ? this.ownerDocument.createTextNode(x) : x, this.firstChild)); }
    insertBefore(child, before) {
        if (child.parentNode) child.parentNode.removeChild(child);
        const at = before ? this.childNodes.indexOf(before) : -1;
        this._text = null;
        child.parentNode = this;
        if (at < 0) this.childNodes.push(child); else this.childNodes.splice(at, 0, child);
        return child;
    }
    removeChild(child) { const at = this.childNodes.indexOf(child); if (at >= 0) { this.childNodes.splice(at, 1); child.parentNode = null; } return child; }
    replaceChildren(...items) { this.textContent = ''; this._text = null; this.append(...items); }
    remove() { if (this.parentNode) this.parentNode.removeChild(this); }
    contains(other) { for (let n = other; n; n = n.parentNode) if (n === this) return true; return false; }
    setAttribute(name, value) { if (name === 'class') this.className = flat(value); else this.attributes[name] = flat(value); }
    getAttribute(name) { if (name === 'class') return this.className; return name in this.attributes ? this.attributes[name] : null; }
    hasAttribute(name) { return name === 'class' ? !!this.className : name in this.attributes; }
    removeAttribute(name) { delete this.attributes[name]; }
    addEventListener(type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); }
    removeEventListener(type, fn) { this.listeners[type] = (this.listeners[type] || []).filter(f => f !== fn); }
    dispatchEvent(event) { let stopped = false; const stop = event.stopImmediatePropagation; event.stopImmediatePropagation = () => { stopped = true; if (stop) stop.call(event); }; (this.listeners[event.type] || []).slice().forEach(fn => { if (!stopped) fn.call(this, event); }); if (stopped) return; const own = this['on' + event.type]; if (typeof own === 'function') own.call(this, event); return true; }
    click() { this.dispatchEvent({ type: 'click', target: this, preventDefault() {}, stopPropagation() {} }); }
    after(...items) { const parent = this.parentNode; if (!parent) return; const next = parent.children[parent.children.indexOf(this) + 1] || null; items.forEach(x => parent.insertBefore(typeof x === 'string' ? this.ownerDocument.createTextNode(x) : x, next)); }
    _walk(visit) { this.children.forEach(c => { visit(c); c._walk(visit); }); }
    querySelectorAll(selector) { const out = []; this._walk(el => { if (matchesSelector(el, selector)) out.push(el); }); return out; }
    querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
    closest(selector) { for (let n = this; n && n.nodeType === 1; n = n.parentNode) if (matchesSelector(n, selector)) return n; return null; }
    matches(selector) { return matchesSelector(this, selector); }
    getBoundingClientRect() { return { left: 0, top: 0, right: 100, bottom: 20, width: 100, height: 20, x: 0, y: 0 }; }
    focus() {} blur() {} scrollIntoView() {} scrollTo() {} select() {} showModal() {} close() {}
    // a canvas
    getContext() { return this.ownerDocument.canvasContext(this); }
    toDataURL() { return 'data:image/png;base64,AAAA'; }
    toBlob(callback) { callback(new Blob(['png'], { type: 'image/png' })); }
    get offsetWidth() { return 100; } get offsetHeight() { return 20; } get clientWidth() { return 100; } get clientHeight() { return 20; }
    get scrollWidth() { return 100; } get scrollHeight() { return 20; }
}
// the text of an innerHTML turned into elements (tags, attributes and text; no entities, no scripts)
const VOID = new Set(['br', 'hr', 'img', 'input', 'meta', 'link']);
function parseFragment(parent, html) {
    const doc = parent.ownerDocument;
    const stack = [parent];
    const re = /<!--[\s\S]*?-->|<\/([\w:-]+)\s*>|<([\w:-]+)((?:\s+[\w:.-]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>|([^<]+)/g;
    let m;
    while ((m = re.exec(html))) {
        const top = stack[stack.length - 1];
        if (m[5] !== undefined) { top.appendChild(doc.createTextNode(m[5])); continue; }
        if (m[1] !== undefined) { if (stack.length > 1) stack.pop(); continue; }
        if (m[2] === undefined) continue;
        const el = doc.createElement(m[2]);
        const attr = /([\w:.-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
        let a;
        while ((a = attr.exec(m[3]))) el.setAttribute(a[1], a[2] !== undefined ? a[2] : a[3] !== undefined ? a[3] : a[4] !== undefined ? a[4] : '');
        top.appendChild(el);
        if (!m[4] && !VOID.has(m[2].toLowerCase())) stack.push(el);
    }
}
class FakeText { constructor(data) { this.data = flat(data); this.nodeType = 3; this.parentNode = null; } get textContent() { return this.data; } }

class FakeDocument {
    constructor() {
        this.canvases = [];
        this.documentElement = new FakeElement(this, 'html');
        this.head = new FakeElement(this, 'head');
        this.body = new FakeElement(this, 'body');
        this.documentElement.appendChild(this.head); this.documentElement.appendChild(this.body);
        this.listeners = {};
        this.readyState = 'complete';
        this.fonts = { ready: Promise.resolve(), load: () => Promise.resolve([]), check: () => true };
        this.title = '';
        this.cookie = '';
    }
    createElement(tag) { const el = new FakeElement(this, tag); if (/^canvas$/i.test(tag)) { el.width = 300; el.height = 150; this.canvases.push(el); } return el; }
    createElementNS(ns, tag) { return this.createElement(tag); }
    createTextNode(data) { return new FakeText(data); }
    createDocumentFragment() { const f = new FakeElement(this, 'fragment'); Object.defineProperty(f, 'nodeType', { value: 11 }); return f; }
    getElementById(id) { return this.documentElement.querySelector('#' + id); }
    querySelector(selector) { return this.documentElement.querySelector(selector); }
    querySelectorAll(selector) { return this.documentElement.querySelectorAll(selector); }
    addEventListener(type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); }
    removeEventListener(type, fn) { this.listeners[type] = (this.listeners[type] || []).filter(x => x !== fn); }
    dispatchEvent(event) { (this.listeners[event.type] || []).slice().forEach(fn => fn.call(this, event)); }
    // a 2D context that remembers what was drawn: calls = [ { name, args } ], texts = every text drawn
    canvasContext(canvas) {
        if (canvas._context) return canvas._context;
        const calls = [], texts = [], state = {};
        const methods = {
            measureText: text => { calls.push({ name: 'measureText', args: [text] }); return { width: flat(text).length * 7, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2 }; },
            createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} }),
            getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h })
        };
        const context = new Proxy(state, {
            get(target, name) {
                if (name === 'canvas') return canvas;
                if (name === 'calls') return calls;
                if (name === 'texts') return texts;
                if (name in methods) return methods[name];
                if (name in target) return target[name];
                return (...args) => { calls.push({ name, args }); if (name === 'fillText' || name === 'strokeText') texts.push(flat(args[0])); };
            },
            set(target, name, value) { target[name] = value; return true; }
        });
        canvas._context = context;
        return context;
    }
}

// ----- a page: the document, the window, and the scripts the page loads
function openPage(options) {
    const html = fs.readFileSync(path.join(root, options.html), 'utf8');
    const doc = new FakeDocument();
    // the elements the page has from the start: the ones with an id (flat, in the body)
    const re = /<([a-zA-Z][\w-]*)\b([^>]*)>/g;
    let m;
    while ((m = re.exec(html))) {
        const id = /\sid="([^"]+)"/.exec(m[2]);
        const titleBox = !id && /class="title-container"/.test(m[2]);     // the editor looks for it by its class
        if ((!id && !titleBox) || (id && doc.getElementById(id[1]))) continue;
        const el = doc.createElement(m[1]);
        if (id) el.id = id[1];
        const cls = /\sclass="([^"]*)"/.exec(m[2]);
        if (cls) el.className = cls[1];
        doc.body.appendChild(el);
    }
    const store = Object.assign({}, options.store);
    const navigations = [];
    const location = {
        search: options.search || '', hash: options.hash || '', pathname: '/' + options.html, protocol: 'https:', host: 'example.org', origin: 'https://example.org',
        replace: url => { navigations.push(url); }, assign: url => { navigations.push(url); }, reload() {}
    };
    let href = 'https://example.org/' + options.html + location.search + location.hash;
    Object.defineProperty(location, 'href', { get: () => href, set: url => { navigations.push(String(url)); } });
    const listeners = {};
    const errors = [];
    const ctx = {
        console: options.console || { log() {}, warn() {}, error: (...a) => { errors.push(a.join(' ')); } },
        document: doc, location, navigations, store,
        navigator: { userAgent: 'node', platform: '', maxTouchPoints: 0, clipboard: { writeText: text => { ctx.copied = text; return Promise.resolve(); } } },
        localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
        sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
        history: { length: 1, state: null, replaceState() {}, pushState() {}, back() {} },
        URL, URLSearchParams, TextEncoder, TextDecoder, Blob, setTimeout, clearTimeout, setInterval, clearInterval,
        atob: t => Buffer.from(t, 'base64').toString('binary'), btoa: t => Buffer.from(t, 'binary').toString('base64'),
        requestAnimationFrame: fn => setTimeout(fn, 0), cancelAnimationFrame: clearTimeout,
        matchMedia: () => ({ matches: false, addEventListener() {}, addListener() {} }), getComputedStyle: () => ({ getPropertyValue: () => '' }),
        devicePixelRatio: 1, innerWidth: 400, innerHeight: 800, scrollTo() {}, alert() {}, confirm: () => true, prompt: () => null,
        fetch: () => Promise.reject(new Error('no network in the checks')),
        addEventListener: (type, fn) => { (listeners[type] = listeners[type] || []).push(fn); }, removeEventListener() {},
        // a picture is "loaded" a moment after it gets its address (and fails if the address is empty)
        Image: function Image() {
            let src = '';
            Object.defineProperty(this, 'src', { get: () => src, set: value => { src = String(value); setTimeout(() => { const f = src ? this.onload : this.onerror; if (typeof f === 'function') f(); }, 0); } });
            this.width = 24; this.height = 24; this.naturalWidth = 24; this.naturalHeight = 24;
            this.addEventListener = () => {};
        },
        HV_INPUT: options.input, errors, fireWindow: (type, event) => (listeners[type] || []).forEach(fn => fn(event || { type })),
        pageErrors: errors
    };
    ctx.window = ctx; ctx.self = ctx; ctx.globalThis = ctx;
    vm.createContext(ctx);

    // the scripts a page loads: the ones in <script src>, then the list its HVData.boot gets
    function scriptsOf() {
        const list = [];
        const plain = /<script[^>]*\ssrc="([^"]+)"/g;
        let s;
        while ((s = plain.exec(html))) list.push(s[1]);
        const boot = /HVData\.boot\(\s*\[([^\]]*)\]/.exec(html);
        if (boot) boot[1].split(',').map(x => x.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean).forEach(x => list.push(x));
        return list;
    }
    const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
    return {
        ctx, doc, store, navigations, errors,
        scripts: scriptsOf(),
        byId: id => doc.getElementById(id),
        // reads and runs the scripts of the page in order (all of them, or the ones you name), then waits for what they started
        async run(only) {
            const list = only || this.scripts;
            list.forEach(file => {
                const code = fs.readFileSync(path.join(root, file), 'utf8').replace(/^(?:const|let) ([A-Za-z_$][\w$]*)\b/gm, 'var $1');
                try { vm.runInContext(code, ctx, { filename: file }); } catch (e) { errors.push(file + ': ' + (e && e.stack || e)); }
            });
            await this.settle();
        },
        async settle(times) { for (let i = 0; i < (times || 8); i++) await wait(0); },
        eval: code => vm.runInContext(code, ctx),
        wait
    };
}

module.exports = { openPage, FakeElement, FakeDocument, matchesSelector };
