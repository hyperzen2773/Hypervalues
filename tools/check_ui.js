// Checks of the pages that people use: the quiz, the results, a description and the pictures to download, run in an imitation
// of a browser (fake_dom.js) with the data of the extension (core): node tools/check_ui.js
const bundle = require('./bundle');
const { openPage } = require('./fake_dom');

let failed = 0;
const check = (name, ok, detail) => {
    if (ok) console.log('ok    ' + name);
    else { failed++; console.log('FAIL  ' + name + (detail ? '\n        ' + detail : '')); }
};
const input = () => [JSON.parse(JSON.stringify(bundle.record))];
const tree = bundle.tree();
const valuesOf = {};          // category -> value ids
bundle.record.entries.filter(e => e.kind === 'value').forEach(e => { (valuesOf[e.data.category] = valuesOf[e.data.category] || []).push(e.data.id); });
const categories = bundle.record.entries.filter(e => e.kind === 'category').map(e => e.data.id);
const withQuestions = categories.filter(c => tree[c] && tree[c][0] && Array.isArray(tree[c][0].options));
const text = el => (el ? el.textContent : '');
const names = list => list.map(el => text(el));

// A walk through a category of the quiz: always the first option, until a value is chosen (the page then goes back to the list)
async function walk(category, choose) {
    const page = openPage({ html: 'quiz.html', search: '?cat=' + category, input: input() });
    await page.run();
    const shown = [];
    for (let step = 0; step < 40 && !page.navigations.length; step++) {
        const buttons = page.byId('buttons').children;
        shown.push({ question: text(page.byId('question')), options: names(buttons) });
        const options = buttons.length - 1;                      // the last button is Back or Previous Question
        if (options < 1) break;
        buttons[Math.min(choose(step, options), options - 1)].click();
        await page.settle(2);
    }
    return { page, shown };
}

// Anything that waits for ever (a picture that never loads ...) must not end the run quietly with checks left out
let finished = false;
process.on('exit', () => { if (!finished) { console.log('FAIL  the checks did not finish: something waited for ever'); process.exitCode = 1; } });
const within = (promise, ms, what) => Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error(what + ' did not finish in ' + ms + ' ms')), ms))]);

(async () => {
    check('the extension has categories with questions to check the quiz with', withQuestions.length >= 3, 'found ' + withQuestions.length);

    // ----- quiz.html
    const category = withQuestions[0];
    const first = await walk(category, () => 0);
    const root = tree[category][0];
    check('quiz: no script of the page fails', first.page.errors.length === 0, first.page.errors[0]);
    check('quiz: the first question is the first of the category, with all its options and a Back button',
        first.shown[0].question === root.text && first.shown[0].options.length === root.options.length + 1 && first.shown[0].options[root.options.length] === 'Back',
        JSON.stringify(first.shown[0]).slice(0, 200));
    check('quiz: the options are the options of the question, in order', root.options.every((o, i) => first.shown[0].options[i] === o.text));
    check('quiz: a second question has a Previous Question button', first.shown.length < 2 || first.shown[1].options[first.shown[1].options.length - 1] === 'Previous Question');
    const saved = JSON.parse(first.page.store.quizAnswers || '{}');
    const chosen = (saved[category] || [])[0];
    check('quiz: choosing a value saves it as a match (+1) in that category and goes back to the list',
        chosen && chosen.agree === 1 && valuesOf[category].includes(chosen.value) && first.page.navigations[0] === 'results.html#cat-' + category,
        JSON.stringify({ saved, nav: first.page.navigations }));
    check('quiz: the value that was chosen is also kept as the main value of the category', JSON.parse(first.page.store.quizResults || '{}')[category] === (chosen && chosen.value));

    const back = await openPage({ html: 'quiz.html', search: '?cat=' + category, input: input() });
    await back.run();
    back.byId('buttons').children[0].click();
    const sub = back.byId('buttons').children;
    if (sub.length > 1 && /Previous Question/.test(text(sub[sub.length - 1]))) {
        const asked = text(back.byId('question'));
        sub[sub.length - 1].click();
        check('quiz: Previous Question goes back to the question before', text(back.byId('question')) === root.text && asked !== root.text);
    } else check('quiz: the first option of the first question leads on to another question or a value', back.navigations.length === 1);
    const out = await openPage({ html: 'quiz.html', search: '?cat=' + category, input: input() });
    await out.run();
    out.byId('buttons').children[out.byId('buttons').children.length - 1].click();
    check('quiz: Back on the first question goes to the list', out.navigations[0] === 'results.html#cat-' + category);

    for (const bad of ['', '?cat=nope', '?cat=constructor', '?cat=__proto__', '?cat=' + categories.find(c => !withQuestions.includes(c))]) {
        if (bad === '?cat=undefined') continue;
        const p = openPage({ html: 'quiz.html', search: bad, input: input() });
        await p.run();
        check('quiz: ' + (bad || 'no category') + ' goes to the list and nothing breaks', p.errors.length === 0 && p.navigations.length === 1 && /^(results|pick)\.html/.test(p.navigations[0]), JSON.stringify({ errors: p.errors[0], nav: p.navigations }));
    }
    const deep = await walk(withQuestions[1], (step, n) => n - 1);
    check('quiz: always taking the last option also ends in a value of the category', deep.page.navigations.length === 1 && deep.shown.length >= 1, JSON.stringify(deep.page.navigations));

    // ----- results.html
    const answers = {};
    const pickCats = categories.filter(c => (valuesOf[c] || []).length >= 2).slice(0, 3);
    pickCats.forEach((c, i) => { answers[c] = [{ value: valuesOf[c][0], agree: 1 }, { value: valuesOf[c][1], agree: i === 0 ? -0.5 : 1 }]; });
    const results = openPage({ html: 'results.html', input: input(), store: { quizAnswers: JSON.stringify(answers) } });
    await results.run();
    check('results: no script of the page fails', results.errors.length === 0, results.errors[0] && results.errors[0].slice(0, 300));
    check('results: every category has its place on the page', categories.every(c => results.byId('cat-' + c)), categories.filter(c => !results.byId('cat-' + c)).join(','));
    const shownValues = results.byId('values-container').textContent;
    const nameOf = id => results.eval(`nameOf(categoryOf['${id}'], '${id}')`.replace('nameOf(', 'HV.nameOf('));
    check('results: each value that was picked is shown with its score',
        pickCats.every(c => answers[c].every(a => shownValues.includes(results.eval(`HV.nameOf(HV.categoryOf['${a.value}'], '${a.value}')`)))), shownValues.slice(0, 200));
    check('results: a score is shown with its sign (+1.00 and \u22120.50)', shownValues.includes('+1.00') && shownValues.includes('\u22120.50'));
    const ranked = results.eval('HV.closestIdeologies(HV.loadAnswers(), null, 1 + HV.CLOSEST_COUNT).map(r => r.label)');
    check('results: the closest ideology is the first of the model, with its percentage', ranked.length > 0 && /^.+ \(\d+(\.\d)?%|<0\.1%\)$|\(/.test(text(results.byId('label'))) && text(results.byId('label')).startsWith(ranked[0] + ' ('), text(results.byId('label')) + ' / ' + ranked[0]);
    const closest = text(results.byId('closest-list'));
    check('results: the next closest ideologies follow in the order of the model, numbered from 1', ranked.slice(1).every((label, i) => closest.includes((i + 1) + '. ' + label)), closest.slice(0, 200));
    const empty = openPage({ html: 'results.html', input: input() });
    await empty.run();
    check('results: with no answers nothing breaks and no ideology is named', empty.errors.length === 0 && !/%/.test(text(empty.byId('label'))), empty.errors[0] && empty.errors[0].slice(0, 300));
    const broken = openPage({ html: 'results.html', input: input(), store: { quizAnswers: '{"economics": 5, "x": [null, {"value": 3}], "constructor": []}' } });
    await broken.run();
    check('results: answers that are not in the shape of answers do not break the page', broken.errors.length === 0, broken.errors[0] && broken.errors[0].slice(0, 300));

    // ----- description.html
    const someValue = valuesOf[pickCats[0]][0];
    const desc = openPage({ html: 'description.html', search: '?id=' + someValue + '&cat=' + pickCats[0] + '&type=value', input: input(), store: { quizAnswers: JSON.stringify(answers) } });
    await desc.run();
    check('description: no script of the page fails', desc.errors.length === 0, desc.errors[0] && desc.errors[0].slice(0, 300));
    const expectedName = desc.eval(`HV.nameOf('${pickCats[0]}', '${someValue}')`);
    check('description: a value shows its name and its definition', text(desc.byId('ideology-title')).toLowerCase().includes(expectedName.toLowerCase()) && text(desc.byId('ideology-description')).length > 0 && text(desc.byId('ideology-description')) !== 'Description coming soon!',
        text(desc.byId('ideology-title')) + ' / ' + text(desc.byId('ideology-description')).slice(0, 80));
    const label = ranked[0];
    const ideology = openPage({ html: 'description.html', search: '?id=' + encodeURIComponent(label) + '&type=ideology', input: input(), store: { quizAnswers: JSON.stringify(answers) } });
    await ideology.run();
    check('description: an ideology shows its name and its definition', ideology.errors.length === 0 && text(ideology.byId('ideology-title')).toLowerCase().includes(label.toLowerCase()) && text(ideology.byId('ideology-description')).length > 20,
        ideology.errors[0] || text(ideology.byId('ideology-title')));
    const missing = openPage({ html: 'description.html', input: input() });
    await missing.run();
    check('description: without an id it says so', text(missing.byId('ideology-title')) === 'NOT FOUND' && missing.errors.length === 0);
    const unknown = openPage({ html: 'description.html', search: '?id=constructor', input: input() });
    await unknown.run();
    check('description: an id that is not an item (constructor) does not break the page', unknown.errors.length === 0 && /coming soon/.test(text(unknown.byId('ideology-description'))), unknown.errors[0] && unknown.errors[0].slice(0, 300));
    const unknownEdit = openPage({ html: 'description.html', search: '?id=constructor&cat=economics&edit=1', input: input() });
    await unknownEdit.run();
    check('description: an id such as constructor with a category does not break the page either (the picture is made from the name)', unknownEdit.errors.length === 0 && /coming soon/.test(text(unknownEdit.byId('ideology-description'))), unknownEdit.errors[0] && unknownEdit.errors[0].slice(0, 300));

    // ----- pick.html (custom mode): the same tiles, the same list and the same search as the page of all values
    {
        const cat = pickCats[0];
        const all = openPage({ html: 'values.html', input: input() });
        await all.run();
        const pick = openPage({ html: 'pick.html', search: '?cat=' + cat, input: input(), store: { hvMode: 'custom' } });
        await pick.run();
        check('pick: no script of the page fails', pick.errors.length === 0, pick.errors[0] && pick.errors[0].slice(0, 300));
        const tiles = pick.byId('values-container').querySelectorAll('.values-flex-container .result-item');
        const shape = tile => tile.children.map(c => c.tagName + '.' + c.className).join(' ');
        const reference = all.byId('values-container').querySelectorAll('.values-flex-container .result-item')[0];
        check('pick: one tile for each value of the category', tiles.length === valuesOf[cat].length, tiles.length + ' / ' + valuesOf[cat].length);
        check('pick: a tile is made like a tile of the page of all values (picture and name)', tiles.length > 0 && tiles.every(tile => shape(tile) === shape(reference)), tiles[0] && shape(tiles[0]) + ' / ' + shape(reference));
        check('pick: the list has the id and the classes that give the tiles their look on phones', !!pick.byId('values-container') && tiles.every(tile => !tile.style.width && !tile.style.maxWidth) && !pick.byId('values-container').querySelector('.values-flex-container').style.cssText);
        const field = pick.ctx.document.querySelector('.hv-search');
        check('pick: there is a search field', !!field);
        if (field) {
            field.value = text(tiles[0]).slice(0, 4);
            field.oninput();
            const shown = tiles.filter(tile => tile.style.display !== 'none');
            check('pick: the search keeps the tiles whose name has the words', shown.length >= 1 && shown.includes(tiles[0]) && shown.length <= tiles.length, String(shown.length));
        }
    }

    // ----- editor.html: adding a category with the title of a removed one brings that one back (and adds nothing)
    {
        const hidden = categories[categories.length - 1];
        const title = bundle.record.entries.find(e => e.kind === 'category' && e.data.id === hidden).data.title;
        const pack = { format: 'hypervalues-pack', version: 1, name: 'My pack', categories: { add: {}, rename: {}, remove: [hidden] }, tree: {}, values: { add: {}, edit: {}, remove: [] }, ideologies: { add: {}, edit: {}, remove: [] } };
        const editor = openPage({ html: 'editor.html', input: input(), store: { hvMode: 'custom', hvPack: JSON.stringify(pack) } });
        editor.ctx.HV_NO_PACK = true;      // what the inline script of editor.html sets (the imitation does not run inline scripts)
        await editor.run();
        const field = editor.ctx.document.querySelectorAll('input').find(node => node.getAttribute('aria-label') === 'Add new category');
        check('editor: the field to add a category is there', !!field && editor.errors.length === 0, editor.errors[0] && editor.errors[0].slice(0, 300));
        if (field) {
            field.value = title;
            field.onchange();
            const saved = JSON.parse(editor.store.hvPack);
            check('editor: a category added with the title of a removed one brings it back and adds no second one',
                saved.categories.remove.length === 0 && Object.keys(saved.categories.add).length === 0, JSON.stringify(saved.categories));
        }
    }

    // ----- values.html and ideologies.html: the search
    for (const [html, box] of [['values.html', 'values-container'], ['ideologies.html', 'ideologies-container']]) {
        const list = openPage({ html, input: input() });
        await list.run();
        const field = list.ctx.document.querySelector('.hv-search');
        const items = list.ctx.document.querySelectorAll('a').filter(el => el.dataset && el.dataset.find);
        check(html + ': no script of the page fails and there is a search with something to find', list.errors.length === 0 && !!field && items.length > 3, list.errors[0] && list.errors[0].slice(0, 300));
        if (field && items.length > 3) {
            const wanted = items[1].dataset.find;
            field.value = wanted;
            field.oninput();
            const shown = items.filter(item => item.style.display !== 'none');
            check(html + ': a search shows what has that name and hides the rest', shown.length >= 1 && shown.length < items.length && shown.every(item => item.dataset.find.includes(wanted)), shown.length + ' of ' + items.length);
            field.value = '\u0001no such name';
            field.oninput();
            check(html + ': a search with no match says so', items.every(item => item.style.display === 'none') && list.ctx.document.querySelectorAll('.hv-caption').some(p => p.textContent === 'Nothing found.' && p.style.display === ''));
            field.value = '';
            field.oninput();
            check(html + ': an empty search shows everything again', items.every(item => item.style.display === ''));
        }
    }

    // ----- results.html: Clear needs a second tap, with no window of the browser
    const clearing = openPage({ html: 'results.html', input: input(), store: { quizAnswers: JSON.stringify(answers) } });
    await clearing.run();
    const clear = clearing.byId('clear-button');
    clear.click();
    check('results: the first tap on Clear keeps the values', Object.keys(JSON.parse(clearing.store.quizAnswers || '{}')).length > 0 && clearing.errors.length === 0, clearing.errors[0]);
    clear.click();
    check('results: the second tap on Clear clears them', Object.keys(JSON.parse(clearing.store.quizAnswers || '{}')).length === 0 && clearing.errors.length === 0, clearing.errors[0]);

    // ----- the writing on a colored bubble is the one that is easier to read
    const ink = color => results.eval(`hvInk('${color}')`);
    check('theme: black writing on a light color and white writing on a dark one', ink('#ffe066') === '#000000' && ink('#222244') === '#ffffff' && ink('#fff') === '#000000' && ink('') === '#ffffff' && ink('#63a9c5') === '#000000' && ink('#6e5d31') === '#ffffff');
    check('theme: a color with eight digits (the form most ideologies have) is read as a whole, not as its first three digits', ink('#3d1833ff') === '#ffffff' && ink('#63a9c5ff') === '#000000' && ink('#ffe066ff') === '#000000');
    check('theme: a color that is nearly transparent is seen over the page, so it gets the ink of the page', ink('#ffffff30') === '#ffffff' && ink('#00000030') === '#ffffff');

    // ----- description.html opened from a link: the tab has its name and Back does not lead nowhere
    const linked = openPage({ html: 'description.html', search: '?id=' + encodeURIComponent(label) + '&type=ideology', input: input() });
    await linked.run();
    check('description: the title of the page is the name of the ideology', linked.ctx.document.title.toLowerCase().includes(label.toLowerCase()), linked.ctx.document.title);
    linked.byId('back-btn').click();
    check('description: Back goes to the results when the page was not opened from the site', linked.navigations[linked.navigations.length - 1] === 'results.html', JSON.stringify(linked.navigations));

    // ----- editor.html: the tabs, the title of the tab, and a window that is a dialog
    const editor = openPage({ html: 'editor.html', input: input(), store: { hvMode: 'custom' } });
    await editor.run();
    await editor.settle(3);
    const strip = editor.ctx.document.getElementById('editor-tabs');
    check('editor: no script of the page fails and the strip has the four tabs with Undo and Redo', editor.errors.length === 0 && ['Values', 'Ideologies', 'Questions', 'Pack', 'Undo', 'Redo'].every((name, i) => text(strip.children[i]) === name), editor.errors[0] && editor.errors[0].slice(0, 300));
    check('editor: the tab that is open is marked, and the title of the page says which it is', strip.children[0].getAttribute('aria-current') === 'page' && editor.ctx.document.title === 'Values - HyperValues', editor.ctx.document.title);
    strip.children[3].click();
    await editor.settle(2);
    check('editor: the title of the page follows the tab', editor.ctx.document.title === 'Pack - HyperValues', editor.ctx.document.title);
    const history = editor.ctx.document.querySelectorAll('button').find(node => text(node) === 'History');
    if (history) {
        history.click();
        await editor.settle(2);
        const dialog = editor.ctx.document.querySelector('.hv-modal');
        check('editor: the window of History is a dialog, and says so when there is no earlier version', !!dialog && dialog.getAttribute('role') === 'dialog' && dialog.getAttribute('aria-modal') === 'true' && /No earlier versions/.test(text(dialog)), dialog && text(dialog));
    } else check('editor: the Pack tab has a History button', false);

    // ----- Explore: a tap near a dot of the map chooses it (the dots are too small for a finger)
    const exploring = openPage({ html: 'results.html', input: input(), store: { quizAnswers: JSON.stringify(answers) } });
    await exploring.run();
    await exploring.settle(3);
    exploring.byId('explore-button').click();
    await exploring.settle(3);
    const panel = exploring.byId('explore-panel');
    for (const name of ['Map', 'Plane']) {
        const entry = panel.querySelectorAll('button, a').find(node => text(node) === name);
        if (entry) { entry.click(); await exploring.settle(3); }
    }
    const mapSvg = panel.querySelectorAll('svg').find(node => node.getAttribute('aria-label') === 'Map');
    const pillsIn = () => panel.querySelectorAll('.closest-pill').length;
    if (mapSvg) {
        const dot = mapSvg.children.filter(node => node.tagName.toLowerCase() === 'circle' && node.getAttribute('r') === '4.5')[0];
        const tap = (x, y) => mapSvg.dispatchEvent({ type: 'click', target: mapSvg, clientX: x, clientY: y, preventDefault() {}, stopPropagation() {} });
        const before = pillsIn();
        tap(5000, 5000);
        check('explore: a tap far from every dot chooses nothing', pillsIn() === before && exploring.errors.length === 0, exploring.errors[0]);
        tap(Number(dot.getAttribute('cx')) * 100 / 600 + 3, Number(dot.getAttribute('cy')) * 20 / 420 + 2);
        check('explore: a tap near a dot shows that ideology', pillsIn() === before + 1 && exploring.errors.length === 0, exploring.errors[0] || before + ' -> ' + pillsIn());
    } else check('explore: the map is shown when Explore opens', false, exploring.errors[0]);

    // ----- Explore: the lens needs a second tap to reset, the long lists of values have a search, a keyboard turns the cube
    {
        const exp = openPage({ html: 'results.html', input: input(), store: { quizAnswers: JSON.stringify(answers) } });
        await exp.run();
        await exp.settle(3);
        exp.byId('explore-button').click();
        await exp.settle(3);
        const area = exp.byId('explore-panel');
        const press = async name => { const entry = area.querySelectorAll('button, a').find(node => text(node) === name); if (entry) { entry.click(); await exp.settle(3); } return !!entry; };
        await press('Map');
        await press('Cube');
        const cube = area.querySelectorAll('svg').find(node => node.getAttribute('aria-label') === 'Map');
        const before = cube && cube.children.map(node => node.getAttribute('cx')).join();
        if (cube) cube.dispatchEvent({ type: 'keydown', key: 'ArrowLeft', target: cube, preventDefault() {}, stopPropagation() {} });
        check('explore: the arrow keys turn the cube', !!cube && cube.getAttribute('tabindex') === '0' && cube.children.map(node => node.getAttribute('cx')).join() !== before && exp.errors.length === 0, exp.errors[0]);
        await press('Lens');
        const reset = area.querySelectorAll('button, a').find(node => text(node) === 'Reset the lens');
        if (reset) {
            reset.click();
            check('explore: the first tap on Reset the lens only asks for the second', reset.classList.contains('hv-armed') && exp.errors.length === 0, exp.errors[0]);
            reset.click();
            check('explore: the second tap resets it', !reset.classList.contains('hv-armed') && exp.errors.length === 0, exp.errors[0]);
        } else check('explore: the Lens tab has Reset the lens', false);
        await press('Start');
        await press('Browse');
        const browse = area.querySelectorAll('a').filter(node => node.dataset && node.dataset.find);
        check('explore: Start > Browse has a search with every value in it', browse.length > 20 && !!area.querySelector('.hv-search') && exp.errors.length === 0, exp.errors[0] || String(browse.length));
        const field = area.querySelectorAll('input').find(node => node.type === 'search');
        if (field && browse.length > 20) {
            field.value = browse[3].dataset.find;
            field.oninput();
            check('explore: that search hides what has another name', browse.some(node => node.style.display === 'none') && browse[3].style.display !== 'none');
        }
        const startLinks = area.querySelectorAll('button, a').filter(node => text(node) === 'Link');
        if (startLinks.length) { startLinks[startLinks.length - 1].click(); await exp.settle(3); }
        const paste = area.querySelectorAll('input').find(node => node.getAttribute('aria-label') === 'Link');
        if (paste) {
            paste.value = 'not a link';
            paste.onchange();
            check('explore: a link with no values is marked, and marked for screen readers too', paste.classList.contains('hv-bad') && paste.getAttribute('aria-invalid') === 'true' && exp.errors.length === 0, exp.errors[0]);
        }
    }

    // ----- the slider: it says its value in words, and the words under it are shortcuts
    {
        const cat = pickCats[0];
        const value = answers[cat][0].value;
        const editing = openPage({ html: 'description.html', search: '?id=' + encodeURIComponent(value) + '&cat=' + encodeURIComponent(cat) + '&edit=1', input: input(), store: { quizAnswers: JSON.stringify(answers) } });
        await editing.run();
        const range = editing.ctx.document.querySelectorAll('input').find(node => node.type === 'range');
        if (!range) check('slider: the page of a value with edit=1 has a slider', false, editing.errors[0]);
        else {
            range.value = 50;
            range.oninput();
            check('slider: a screen reader gets the word with the number', range.getAttribute('aria-valuetext') === '+0.50, Moderately match', range.getAttribute('aria-valuetext'));
            const shortcuts = editing.ctx.document.querySelectorAll('span').filter(node => node.getAttribute('role') === 'button');
            check('slider: the three words under it are shortcuts', shortcuts.map(node => text(node)).join() === 'Opposite,Neutral,Match', shortcuts.map(node => text(node)).join());
            if (shortcuts.length === 3) {
                shortcuts[0].click();
                const low = Number(range.value);
                shortcuts[2].click();
                const high = Number(range.value);
                shortcuts[1].click();
                check('slider: Opposite, Match and Neutral set -1, +1 and 0', low === -100 && high === 100 && Number(range.value) === 0 && editing.errors.length === 0, [low, high, range.value, editing.errors[0]].join(' '));
            }
        }
    }

    // ----- results.html with a pack that has a part that cannot be used: the list is on the page (a phone has no tooltip)
    {
        const probe = openPage({ html: 'results.html', input: input(), store: { hvMode: 'custom' } });
        await probe.run();
        const pack = probe.eval(`(function () { const p = HVPack.emptyPack('Test pack'); p.values.remove.push('no_such_value_x'); return JSON.stringify(p); })()`);
        const withPack = openPage({ html: 'results.html', input: input(), store: { hvMode: 'custom', hvPack: pack } });
        await withPack.run();
        await withPack.settle(3);
        const folded = withPack.ctx.document.querySelectorAll('details')[0];
        check('custom: a part of the pack that was left out is listed on the page, with its reason', !!folded && /1 change of the pack was left out/.test(text(folded)) && /no_such_value_x/.test(text(folded)) && withPack.errors.length === 0, (folded && text(folded)) || withPack.errors[0]);
    }

    // ----- share_image.js: the pictures to download
    const drawer = results;                       // the page above has HVImage loaded, with the answers in its storage
    const kinds = drawer.eval('Object.keys(HVImage.SIZES)');
    check('image: there is a picture for phones and one for computers', kinds.includes('phone') && kinds.includes('computer'), kinds.join());
    const drawnTexts = {};
    for (const kind of kinds) {
        let failure = null, context = null;
        try {
            const rankedFull = drawer.eval('HV.closestIdeologies(HV.loadAnswers(), null, 1 + HV.CLOSEST_COUNT)');
            drawer.ctx.__kind = kind; drawer.ctx.__ranked = rankedFull;
            drawer.eval(`(function () { const made = []; HVImage.draw(__kind, HV.loadAnswers(), __ranked, {}, (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; made.push(c); return c; }, 1); __canvas = made[0]; })()`);
            context = drawer.ctx.__canvas.getContext('2d');
        } catch (e) { failure = e; }
        check('image: the ' + kind + ' picture is drawn without an error', !failure, failure && String(failure.stack || failure).slice(0, 300));
        if (context) {
            drawnTexts[kind] = context.texts.join(' ');   // a long name is drawn in more than one line
            const size = drawer.eval(`HVImage.SIZES.${kind}`);
            check('image: the ' + kind + ' picture has the size it should (' + size.w + ' x ' + size.h + ')', drawer.ctx.__canvas.width === size.w && drawer.ctx.__canvas.height === size.h);
            check('image: the ' + kind + ' picture names the closest ideology', drawnTexts[kind].includes(ranked[0]), drawnTexts[kind].slice(0, 200));
            const squash = x => x.replace(/[\s-]+/g, '');          // a name may be broken into lines, also after a hyphen
            check('image: the ' + kind + ' picture names the values that were picked', pickCats.every(c => answers[c].every(a => squash(drawnTexts[kind]).includes(squash(drawer.eval(`HV.nameOf('${c}', '${a.value}')`))))));
        }
    }
    let downloadFailure = null, used = null;
    try { used = await within(drawer.eval('HVImage.download(HV.loadAnswers(), 1)'), 20000, 'download()'); } catch (e) { downloadFailure = e; }
    check('image: download() makes every picture at the size asked for', !downloadFailure && kinds.every(k => used && used[k] === 1), downloadFailure && String(downloadFailure.stack || downloadFailure).slice(0, 300));
    const noAnswers = openPage({ html: 'results.html', input: input() });
    await noAnswers.run();
    let emptyFailure = null;
    {
        // where the pictures cannot be saved by a script (iPhones, the browsers of apps) they are shown in a window
        const viewer = drawer.ctx.document.getElementById('hv-image-viewer');
        if (viewer) {
            check('image: the window of the pictures is a dialog', viewer.getAttribute('role') === 'dialog' && viewer.getAttribute('aria-modal') === 'true');
            drawer.ctx.document.dispatchEvent({ type: 'keydown', key: 'Escape', preventDefault() {}, stopPropagation() {} });
            check('image: Escape closes the window of the pictures', !drawer.ctx.document.getElementById('hv-image-viewer') && drawer.errors.length === 0, drawer.errors[0]);
        }
    }
    try { await within(noAnswers.eval('HVImage.download({}, 1)'), 20000, 'download()'); } catch (e) { emptyFailure = e; }
    check('image: a picture with no answers is made too', !emptyFailure, emptyFailure && String(emptyFailure.stack || emptyFailure).slice(0, 300));

    finished = true;
    console.log(failed ? '\n' + failed + ' check(s) failed' : '\nall ui checks passed');
    process.exitCode = failed ? 1 : 0;      // not process.exit: it can cut the last lines off when the output is piped
})().catch(e => { console.error(e); process.exit(1); });
