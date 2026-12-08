// Custom mode: the values of one category (pick.html?cat=economics) as a list to choose from, next to the
// question tree (which a pack can change). Choosing a value adds it with agreement 1 and goes back to the list of categories (results.html).
const params = new URLSearchParams(window.location.search);
const category = params.get('cat');

function backToList() {
    window.location.href = category ? `results.html#cat-${category}` : 'results.html';
}

if (!HVPack.isCustom()) {
    window.location.replace(category ? `quiz.html?cat=${encodeURIComponent(category)}` : 'results.html');
} else if (!category || !Object.prototype.hasOwnProperty.call(resultsMapping, category)) {
    window.location.replace('results.html');
} else {
    const answers = HV.loadAnswers();
    const list = answers[category] || [];
    document.getElementById('pick-title').textContent = 'Pick a value';
    const container = document.getElementById('pick-container');
    const section = document.createElement('div');
    section.className = 'category-section';
    const heading = document.createElement('h2');
    heading.className = 'category-title';
    heading.textContent = categoryTitles[category] || category;
    section.appendChild(heading);
    const total = Object.keys(resultsMapping[category]).length;
    const added = Object.keys(resultsMapping[category]).filter(id => list.some(item => item.value === id)).length;
    const caption = document.createElement('p');
    caption.className = 'hv-caption';
    caption.style.margin = '0 0 14px';
    caption.textContent = `${added} of ${total} added`;
    const find = document.createElement('input');
    find.type = 'search';
    find.placeholder = 'Search';
    find.className = 'hv-input hv-search';
    find.setAttribute('aria-label', 'Search values');
    section.appendChild(caption);
    section.appendChild(find);
    const flex = document.createElement('div');
    flex.className = 'values-flex-container';
    flex.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));justify-items:center;';

    const ids = Object.keys(resultsMapping[category]);
    ids.forEach(id => {
        const done = list.find(item => item.value === id);
        const tile = document.createElement('a');
        tile.className = 'result-item';
        tile.style.width = '100%';
        tile.style.maxWidth = '140px';
        tile.style.textDecoration = 'none';
        tile.style.color = 'inherit';
        tile.href = done ? `description.html?id=${id}&cat=${category}&edit=1` : '#';
        if (done) {
            tile.classList.add('hv-set-aside');
            } else {
            tile.onclick = event => {
                event.preventDefault();
                const entries = answers[category] || (answers[category] = []);
                entries.push({ value: id, agree: 1 });
                HV.saveAnswers(answers);
                backToList();
            };
        }

        const img = document.createElement('img');
        img.src = HVPack.iconUrl(category, id);
        img.className = 'result-icon';
        img.alt = '';
        img.style.borderRadius = '50%';
        img.onerror = () => { img.style.display = 'none'; };

        const name = document.createElement('p');
        name.className = 'result-text';
        setName(name, HV.nameOf(category, id));

        tile.appendChild(img);
        tile.appendChild(name);
        tile.dataset.name = HV.nameOf(category, id).toLowerCase();
        flex.appendChild(tile);
    });
    section.appendChild(flex);
    const nothing = document.createElement('p');
    nothing.className = 'hv-caption';
    nothing.textContent = 'Nothing found.';
    nothing.style.display = 'none';
    section.appendChild(nothing);
    find.oninput = () => {
        const query = find.value.trim().toLowerCase();
        let shown = 0;
        Array.from(flex.children).forEach(tile => {
            const match = !query || tile.dataset.name.includes(query);
            tile.style.display = match ? '' : 'none';
            if (match) shown++;
        });
        nothing.style.display = shown ? 'none' : '';
    };
    container.appendChild(section);
    if (typeof fitNames === 'function') fitNames(container);

    // If the category has questions (with the changes of the pack), they are another way to get a value
    HVPack.loadTree().then(tree => {
        const list = tree[category];
        if (!Array.isArray(list) || !list.length || !Array.isArray(list[0].options)) return;
        const questions = document.createElement('button');
        questions.textContent = 'Questions';
        questions.onclick = () => { window.location.href = `quiz.html?cat=${encodeURIComponent(category)}`; };
        const buttons = document.getElementById('pick-buttons');
        buttons.insertBefore(questions, buttons.firstChild);
    }).catch(() => {});
}
