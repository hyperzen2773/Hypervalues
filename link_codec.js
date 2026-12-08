// Pack links: a whole pack in a web address, as small as it can be made. Load after link_primer.js (and pack.js).
//
// A pack becomes a short text (its JSON without what the site already knows), the text is squeezed by a small context
// model that has first read link_primer.js (the words and names of the site, and the shape of a pack, so it already
// expects them), and the bytes become letters that are safe in an address. The primer must never change once links
// exist: a link needs the same model to be read. Another primer would be another first letter of the code.
// The model is integers only, so every browser makes and reads the same bits.
const HVLink = (function () {
    const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    const VERSION = 'a';                       // the first letter of a code: the primer it was made with
    const MAX_BYTES = 400000;                  // the longest pack text read from a link

    // ----- logistic helpers, integers only
    const SQ = [1, 2, 3, 6, 10, 16, 27, 45, 73, 120, 194, 310, 488, 747, 1101, 1546, 2047, 2549, 2994, 3348, 3607, 3785, 3901, 3975, 4022, 4050, 4068, 4079, 4085, 4089, 4092, 4093, 4094];
    function squash(d) {
        if (d > 2047) return 4095;
        if (d < -2047) return 0;
        const w = d & 127, i = (d >> 7) + 16;
        return (SQ[i] * (128 - w) + SQ[i + 1] * w + 64) >> 7;
    }
    const STRETCH = new Int16Array(4096);
    (function () {
        let pi = 0;
        for (let x = -2047; x <= 2047; x++) { const v = squash(x); for (let i = pi; i <= v; i++) STRETCH[i] = x; pi = v + 1; }
        for (let i = pi; i < 4096; i++) STRETCH[i] = 2047;
    })();
    const RATE = new Int32Array(256);
    for (let n = 0; n < 256; n++) RATE[n] = Math.floor(4096 / (n + 1.6));

    // ----- the model: orders 1 to 4 and 6, a word, order 0 and a match with what it has seen, mixed.
    // A table slot holds a probability (16 bits) and how many times it was used (8 bits). The slots of one context
    // are kept together, 15 for each half byte, so that a bit costs one trip to memory per half byte, not one per bit.
    const TABLE_BITS = 22, INPUTS = 9, LIMIT = 60;
    function Model() {
        this.T = new Uint32Array(1 << TABLE_BITS).fill(32768 << 8);
        this.P0 = new Uint16Array(256).fill(32768);
        this.MM = new Uint16Array(64 * 2).fill(32768);
        this.W = new Int32Array(1024 * INPUTS).fill(14000);
        this.H = new Uint8Array(1 << 21);
        this.n = 0;
        this.MT = new Int32Array(1 << 18);
        this.len = 0; this.ptr = 0;
        this.hb = new Int32Array(6);
        this.base = new Int32Array(6);
        this.idx = new Int32Array(6);
        this.st = new Int32Array(INPUTS);
        this.c0 = 1; this.bit = 0; this.c4 = 0; this.c8 = 0; this.word = 0; this.prev = 0;
        this.wset = 0; this.mctx = -1; this.pr = 2048;
        this.byteStart();
    }
    Model.prototype.byteStart = function () {
        const c4 = this.c4, c8 = this.c8, hb = this.hb;
        hb[0] = Math.imul(c4 & 0xff, 0x3D4D51CB) + 1;
        hb[1] = Math.imul(c4 & 0xffff, 0x2C1B3C6D) + 2;
        hb[2] = Math.imul(c4 & 0xffffff, 0x297A2D39) + 3;
        hb[3] = Math.imul(c4, 0x1B873593) + 4;
        hb[4] = Math.imul(c4 ^ Math.imul(c8 & 0xffff, 0x85EBCA6B), 0x27D4EB2F) + 5;
        hb[5] = Math.imul(this.word ^ Math.imul(this.prev, 0x9E3779B1), 0x165667B1) + 6;
        this.nibble(1);
    };
    // where the slots of each context for the coming half byte are
    Model.prototype.nibble = function (c0) {
        const hb = this.hb, base = this.base;
        for (let i = 0; i < 6; i++) base[i] = (Math.imul(hb[i] ^ Math.imul(c0, 0x2545F491), 0x9E3779B1) >>> (32 - TABLE_BITS)) & ~15;
    };
    Model.prototype.predict = function () {
        const c0 = this.c0, st = this.st, T = this.T, bit = this.bit, idx = this.idx, base = this.base;
        const part = bit < 4 ? c0 : ((1 << (bit - 4)) | (c0 & ((1 << (bit - 4)) - 1)));
        for (let i = 0; i < 6; i++) {
            const ix = base[i] + part;
            idx[i] = ix;
            st[i] = STRETCH[T[ix] >>> 12];
        }
        st[6] = STRETCH[this.P0[c0] >> 4];
        // match model
        let bucket = 0;
        this.mctx = -1;
        st[7] = 0;
        if (this.len > 0) {
            const eb = this.H[this.ptr] | 256;
            if ((eb >> (8 - bit)) === c0) {
                const e = (eb >> (7 - bit)) & 1;
                const l = this.len > 31 ? 31 : this.len;
                this.mctx = l * 2 + e;
                st[7] = STRETCH[this.MM[this.mctx] >> 4];
                bucket = this.len < 8 ? 1 : this.len < 16 ? 2 : 3;
            }
        }
        st[8] = 256;
        const w0 = (c0 + 256 * bucket) * INPUTS, W = this.W;
        this.wset = w0;
        const dot = st[0] * W[w0] + st[1] * W[w0 + 1] + st[2] * W[w0 + 2] + st[3] * W[w0 + 3] + st[4] * W[w0 + 4] + st[5] * W[w0 + 5] + st[6] * W[w0 + 6] + st[7] * W[w0 + 7] + st[8] * W[w0 + 8];
        let d = dot >> 16;
        if (d > 2047) d = 2047; else if (d < -2047) d = -2047;
        let pr = squash(d);
        if (pr < 1) pr = 1; else if (pr > 4095) pr = 4095;
        this.pr = pr;
        return pr;
    };
    Model.prototype.update = function (y) {
        const st = this.st, W = this.W, w0 = this.wset, T = this.T, idx = this.idx;
        const err = ((y << 12) - this.pr) * 6;
        for (let i = 0; i < INPUTS; i++) W[w0 + i] += (st[i] * err + 0x8000) >> 16;
        const target = y << 16;
        for (let i = 0; i < 6; i++) {
            const ix = idx[i], v = T[ix], n = v & 255;
            let p = v >>> 8;
            p += ((target - p) * RATE[n]) >> 12;
            if (p < 24) p = 24; else if (p > 65511) p = 65511;
            T[ix] = (p << 8) | (n < LIMIT ? n + 1 : n);
        }
        const c0 = this.c0;
        let p0 = this.P0[c0];
        p0 += ((target - p0) * 160) >> 12;
        this.P0[c0] = p0 < 24 ? 24 : p0 > 65511 ? 65511 : p0;
        if (this.mctx >= 0) {
            let m = this.MM[this.mctx];
            m += ((target - m) * 200) >> 12;
            this.MM[this.mctx] = m < 24 ? 24 : m > 65511 ? 65511 : m;
        }
        this.c0 = (c0 << 1) | y;
        this.bit++;
        if (this.bit === 8) this.byteEnd(this.c0 & 255);
        else if (this.bit === 4) this.nibble(this.c0);
    };
    Model.prototype.byteEnd = function (b) {
        const H = this.H;
        if (this.n < H.length) H[this.n++] = b;
        this.c8 = (this.c8 << 8) | (this.c4 >>> 24);
        this.c4 = (this.c4 << 8) | b;
        const isLetter = (b >= 65 && b <= 90) || (b >= 97 && b <= 122);
        if (isLetter) this.word = (Math.imul(this.word, 263) + (b | 32)) | 0;
        else if (this.word !== 0) { this.prev = this.word; this.word = 0; }
        // match model: follow the match, or look for a new one by the last 4 bytes
        if (this.len > 0 && H[this.ptr] === b) { this.len++; this.ptr++; } else this.len = 0;
        const n = this.n;
        if (n >= 4) {
            const key = (Math.imul(this.c4, 0x9E3779B1) >>> 14);
            if (this.len === 0) {
                const cand = this.MT[key];
                if (cand > 0) {
                    let l = 0;
                    while (l < 32 && cand - 1 - l >= 0 && H[cand - 1 - l] === H[n - 1 - l]) l++;
                    if (l >= 4) { this.len = l; this.ptr = cand; }
                }
            }
            this.MT[key] = n;
        }
        this.c0 = 1; this.bit = 0;
        this.byteStart();
    };
    // reads a text without coding it, so that the model expects what the text holds
    Model.prototype.learn = function (bytes) {
        for (let i = 0; i < bytes.length; i++) {
            const b = bytes[i];
            for (let k = 7; k >= 0; k--) { this.predict(); this.update((b >> k) & 1); }
        }
    };
    // a copy of a model with all it has learned, so that the primer is read once, not at every link
    Model.prototype.clone = function () {
        const copy = Object.create(Model.prototype);
        Object.keys(this).forEach(key => { const v = this[key]; copy[key] = (v && v.slice) ? v.slice() : v; });
        return copy;
    };
    let readyModel = null;
    function primed() {
        if (!readyModel) {
            const model = new Model();
            const encoder = new TextEncoder();
            model.learn(encoder.encode(HV_LINK_PRIMER));
            (typeof HV_LINK_SAMPLES !== 'undefined' ? HV_LINK_SAMPLES : []).forEach(sample => model.learn(tokenize(encoder.encode(sample))));
            readyModel = model;
        }
        return readyModel.clone();
    }

    // ----- the arithmetic coder
    function compress(bytes) {
        const model = primed();
        const out = [];
        let x1 = 0, x2 = 0xffffffff;
        for (let i = 0; i < bytes.length; i++) {
            const b = bytes[i];
            for (let k = 7; k >= 0; k--) {
                const y = (b >> k) & 1;
                const p = model.predict();
                const mid = (x1 + (((x2 - x1) >>> 12) * p)) >>> 0;
                if (y) x2 = mid; else x1 = (mid + 1) >>> 0;
                model.update(y);
                while (((x1 ^ x2) & 0xff000000) === 0) {
                    out.push(x2 >>> 24);
                    x1 = (x1 << 8) >>> 0;
                    x2 = ((x2 << 8) | 255) >>> 0;
                }
            }
        }
        // the fewest bytes that name a number inside [x1, x2]; the reader supplies zeros after them
        for (let k = 1; k <= 4; k++) {
            const unit = Math.pow(2, 32 - 8 * k);
            const v = Math.ceil(x1 / unit) * unit;
            if (v <= x2) { for (let j = 0; j < k; j++) out.push(Math.floor(v / Math.pow(2, 24 - 8 * j)) & 255); break; }
        }
        while (out.length && out[out.length - 1] === 0) out.pop();
        return Uint8Array.from(out);
    }
    // how many bits each byte costs (for tuning, not for links)
    function costs(bytes) {
        const model = primed();
        const out = [];
        for (let i = 0; i < bytes.length; i++) {
            let bits = 0;
            for (let k = 7; k >= 0; k--) {
                const y = (bytes[i] >> k) & 1;
                const p = model.predict();
                bits -= Math.log2(y ? p / 4096 : 1 - p / 4096);
                model.update(y);
            }
            out.push(bits);
        }
        return out;
    }
    function decompress(payload, length) {
        const model = primed();
        let pos = 0;
        const next = () => (pos < payload.length ? payload[pos++] : (pos++, 0));
        let x1 = 0, x2 = 0xffffffff, x = 0;
        for (let i = 0; i < 4; i++) x = ((x << 8) | next()) >>> 0;
        const out = new Uint8Array(length);
        for (let i = 0; i < length; i++) {
            let c = 0;
            for (let k = 0; k < 8; k++) {
                const p = model.predict();
                const mid = (x1 + (((x2 - x1) >>> 12) * p)) >>> 0;
                const y = x <= mid ? 1 : 0;
                if (y) x2 = mid; else x1 = (mid + 1) >>> 0;
                model.update(y);
                c = (c << 1) | y;
                while (((x1 ^ x2) & 0xff000000) === 0) {
                    x1 = (x1 << 8) >>> 0;
                    x2 = ((x2 << 8) | 255) >>> 0;
                    x = ((x << 8) | next()) >>> 0;
                }
            }
            out[i] = c;
        }
        return out;
    }

    // ----- letters: the length (5 bits a letter, the sixth says that more follow), then the bytes, 6 bits a letter
    function toLetters(length, bytes) {
        let text = VERSION;
        let n = length;
        for (;;) { const low = n & 31; n >>>= 5; text += LETTERS[low | (n ? 32 : 0)]; if (!n) break; }
        let acc = 0, bits = 0;
        for (let i = 0; i < bytes.length; i++) {
            acc = (acc << 8) | bytes[i]; bits += 8;
            while (bits >= 6) { text += LETTERS[(acc >> (bits - 6)) & 63]; bits -= 6; }
            acc &= (1 << bits) - 1;
        }
        if (bits) text += LETTERS[(acc << (6 - bits)) & 63];
        return text;
    }
    function fromLetters(text) {
        if (typeof text !== 'string' || text[0] !== VERSION) return null;
        let i = 1, length = 0, shift = 0;
        for (;;) {
            const v = LETTERS.indexOf(text[i++]);
            if (v < 0) return null;
            length += (v & 31) * Math.pow(2, shift); shift += 5;
            if (!(v & 32)) break;
            if (shift > 25) return null;
        }
        if (length < 1 || length > MAX_BYTES) return null;
        const bytes = [];
        let acc = 0, bits = 0;
        for (; i < text.length; i++) {
            const v = LETTERS.indexOf(text[i]);
            if (v < 0) return null;
            acc = (acc << 6) | v; bits += 6;
            if (bits >= 8) { bytes.push((acc >> (bits - 8)) & 255); bits -= 8; acc &= (1 << bits) - 1; }
        }
        // The length claimed by the link is what is decoded, and decoding costs time for every byte of it: a link that
        // claims far more than its letters can hold (an honest one never gives more than 3000 bytes for a byte, as a
        // bit costs at least 1/4096 of a bit) is not read, instead of keeping the page busy for seconds.
        if (length > Math.max(4096, bytes.length * 3000)) return null;
        return { length, bytes: Uint8Array.from(bytes) };
    }

    // ----- names the site already has (value ids, ideology labels, categories, groups) are written as two bytes
    // when they stand alone in quotes: 1 or 2, then the byte of the number. Nothing else in the text has these bytes.
    let wordIndex = null;
    function words() {
        if (!wordIndex) {
            wordIndex = new Map();
            (typeof HV_LINK_WORDS !== 'undefined' ? HV_LINK_WORDS : []).forEach((w, i) => { if (!wordIndex.has(w)) wordIndex.set(w, i); });
        }
        return wordIndex;
    }
    function tokenize(bytes) {
        const index = words();
        if (!index.size) return bytes;
        const out = [];
        const decoder = new TextDecoder('utf-8');
        let i = 0;
        while (i < bytes.length) {
            const b = bytes[i];
            if (b !== 34) { out.push(b); i++; continue; }
            let j = i + 1, plain = true;
            while (j < bytes.length && bytes[j] !== 34) { if (bytes[j] === 92) { plain = false; j++; } j++; }
            if (j >= bytes.length) { for (; i < bytes.length; i++) out.push(bytes[i]); break; }
            const at = plain ? index.get(decoder.decode(bytes.subarray(i + 1, j))) : undefined;
            if (at !== undefined && at < 512) { out.push(1 + (at >> 8), at & 255); }
            else for (let k = i; k <= j; k++) out.push(bytes[k]);
            i = j + 1;
        }
        return Uint8Array.from(out);
    }
    function detokenize(bytes) {
        const list = typeof HV_LINK_WORDS !== 'undefined' ? HV_LINK_WORDS : [];
        const encoder = new TextEncoder();
        const out = [];
        for (let i = 0; i < bytes.length; i++) {
            const b = bytes[i];
            if ((b === 1 || b === 2) && i + 1 < bytes.length) {
                const word = list[(b - 1) * 256 + bytes[i + 1]];
                if (word === undefined) throw new Error('unknown name');
                out.push(34); encoder.encode(word).forEach(x => out.push(x)); out.push(34);
                i++;
            } else out.push(b);
        }
        return Uint8Array.from(out);
    }

    // ----- a pack as a short text: without what is always the same or empty. Only the parts a pack always has are
    // left out when empty (the reader puts them back); inside them nothing is changed, so the same pack comes back.
    function packText(pack) {
        const copy = JSON.parse(JSON.stringify(pack));
        delete copy.format; delete copy.version;
        const empty = v => (Array.isArray(v) ? v.length === 0 : v && typeof v === 'object' && Object.keys(v).length === 0);
        ['categories', 'values', 'ideologies'].forEach(section => {
            if (!copy[section] || typeof copy[section] !== 'object') return;
            Object.keys(copy[section]).forEach(key => { if (empty(copy[section][key])) delete copy[section][key]; });
            if (empty(copy[section])) delete copy[section];
        });
        if (empty(copy.tree)) delete copy.tree;
        const body = { name: copy.name };
        delete copy.name;
        Object.keys(copy).forEach(k => { body[k] = copy[k]; });
        return JSON.stringify(body);
    }
    function textPack(text) {
        const raw = JSON.parse(text);
        raw.format = 'hypervalues-pack';
        raw.version = 1;
        return raw;
    }

    function encode(pack) {
        const bytes = tokenize(new TextEncoder().encode(packText(pack)));
        if (bytes.length > MAX_BYTES) return null;
        return toLetters(bytes.length, compress(bytes));
    }
    // { pack, errors }: the pack is checked as any pack file is
    function decode(code) {
        let parts = null;
        try { parts = fromLetters(String(code || '').trim()); } catch (e) { parts = null; }
        if (!parts) return { pack: null, errors: ['This is not a pack link.'] };
        let text = '';
        try { text = new TextDecoder('utf-8', { fatal: true }).decode(detokenize(decompress(parts.bytes, parts.length))); } catch (e) { return { pack: null, errors: ['This is not a pack link.'] }; }
        let raw = null;
        try { raw = textPack(text); } catch (e) { return { pack: null, errors: ['This is not a pack link.'] }; }
        return HVPack.validate(raw);
    }
    // The page that opens a pack link: pack.html next to the page that makes it
    function url(pack, base) {
        const code = encode(pack);
        if (code === null) return null;
        const folder = base || (location.origin && location.origin !== 'null' ? location.origin + location.pathname.replace(/[^/]*$/, '') : '');
        return folder + 'pack.html#' + code;
    }
    // finds the code in whatever was pasted
    function codeFrom(text) {
        const s = String(text || '').trim();
        const at = s.indexOf('pack.html#');
        return at >= 0 ? s.slice(at + 10) : (s[0] === '#' ? s.slice(1) : s);
    }
    return { encode, decode, url, codeFrom, compress, decompress, costs, tokenize, detokenize, packText, textPack, toLetters, fromLetters, VERSION };
})();
