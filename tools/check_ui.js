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
    try { await within(noAnswers.eval('HVImage.download({}, 1)'), 20000, 'download()'); } catch (e) { emptyFailure = e; }
    check('image: a picture with no answers is made too', !emptyFailure, emptyFailure && String(emptyFailure.stack || emptyFailure).slice(0, 300));

    finished = true;
    console.log(failed ? '\n' + failed + ' check(s) failed' : '\nall ui checks passed');
    process.exitCode = failed ? 1 : 0;      // not process.exit: it can cut the last lines off when the output is piped
})().catch(e => { console.error(e); process.exit(1); });
