// Item links: one value, one ideology, one picture, the questions of a category ... in a web address, as small as it can
// be made, the way a pack link is (see link_codec.js, which this uses: load it, and link_primer.js, before this file).
// A link holds a text, the JSON of the item with a "kind" in front, squeezed by the same model that has read the words and
// names of the site. Nothing is stored anywhere but in the link, so a file of links (one for each line) is a whole extension.
//
//   HVItems.encode('value', { id, category, name, ... })  ->  a code (letters), or null if it is too big
//   HVItems.decode(code)                                  ->  { kind, data } or { error }
//   HVItems.codeFrom(text)                                ->  the code in whatever was pasted (a link, or the code)
//   HVItems.url(code, base)                               ->  the link that opens the item on link.html
//
// The kinds, and what each holds (hvext.js checks them):
//   extension   name, description, author, license, homepage      (the first line of a file of links)
//   category    id, title
//   value       id, category, name, definition, source
//   icon        value (an id), svg                                (the picture of a value)
//   ideology    name, group, color, definition, stances, keys
//   questions   category, questions [ ... ]                       (all the questions of a category)
//   question    category, question { id, text, options }          (one question, added to its category)
//   order       groups [ { name, ideologies } ]
//   description name, text                                        (the text of a value or an ideology, or of another name)
//   stance      ideology (a name), value (an id), score           (changes one stance; 0 takes it away)
//   collection  codes [ ... ]                                     (other links, as one link)
const HVItems = (function () {
    const KINDS = ['extension', 'category', 'value', 'icon', 'ideology', 'questions', 'question', 'order', 'description', 'stance', 'collection'];

    function encode(kind, data) {
        if (!KINDS.includes(kind)) return null;
        const body = { kind };
        Object.keys(data).forEach(key => { if (key !== 'kind') body[key] = data[key]; });
        const bytes = HVLink.tokenize(new TextEncoder().encode(JSON.stringify(body)));
        return HVLink.toLetters(bytes.length, HVLink.compress(bytes));
    }
    function decode(code) {
        let parts = null;
        try { parts = HVLink.fromLetters(String(code || '').trim()); } catch (e) { parts = null; }
        if (!parts) return { error: 'This is not a link of this site.' };
        let raw;
        try {
            const text = new TextDecoder('utf-8', { fatal: true }).decode(HVLink.detokenize(HVLink.decompress(parts.bytes, parts.length)));
            raw = JSON.parse(text);
        } catch (e) { return { error: 'This is not a link of this site.' }; }
        if (!raw || typeof raw !== 'object' || Array.isArray(raw) || !KINDS.includes(raw.kind)) return { error: 'This link is not an item (it may be a pack link).' };
        const kind = raw.kind;
        delete raw.kind;
        return { kind, data: raw };
    }
    // the code in a pasted link, or the text itself if it is a code: what follows the last #
    function codeFrom(text) {
        const s = String(text || '').trim();
        const at = s.lastIndexOf('#');
        return (at >= 0 ? s.slice(at + 1) : s).trim();
    }
    function url(code, base) {
        const folder = base || (typeof location !== 'undefined' && location.origin && location.origin !== 'null' ? location.origin + location.pathname.replace(/[^/]*$/, '') : '');
        return folder + 'link.html#' + code;
    }
    return { KINDS, encode, decode, codeFrom, url };
})();
if (typeof module === 'object' && module.exports) module.exports = HVItems;
