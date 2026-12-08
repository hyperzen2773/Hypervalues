        const urlParams = new URLSearchParams(window.location.search);
        const itemId = urlParams.get('id');
        const category = urlParams.get('cat');
        const type = urlParams.get('type');

        const titleEl = document.getElementById('ideology-title');
        const descEl = document.getElementById('ideology-description');
        const iconEl = document.getElementById('ideology-icon');
        const sourceBtn = document.getElementById('icon-source-btn');
        const originalSign = document.getElementById('original-work-sign');
        // the tables of data.js are plain objects: an id such as "constructor" must not find what every object has
        const own = (table, key) => Object.prototype.hasOwnProperty.call(table, key);
        const lookup = (table, key) => (own(table, key) ? table[key] : undefined);
        const describe = id => lookup(descriptions, id) || "Description coming soon!";

        if (!itemId) {
            titleEl.innerText = "NOT FOUND";
            descEl.innerText = "No item specified.";
            iconEl.style.display = 'none';
            sourceBtn.style.display = 'none';
            originalSign.style.display = 'none';
        } else if (type === 'ideology') {
            titleEl.innerText = itemId.toUpperCase();
            iconEl.style.display = 'none';
            sourceBtn.style.display = 'none';
            originalSign.style.display = 'none';
            descEl.innerText = describe(itemId);
            buildViewer(itemId);
        } else {
            const prettyName = lookup(lookup(resultsMapping, category) || {}, itemId) || itemId.replace(/_/g, ' ');

            titleEl.innerText = prettyName.toUpperCase();
            iconEl.src = HVPack.iconUrl(category, itemId);
            iconEl.onerror = () => { iconEl.style.display = 'none'; };
            descEl.innerText = describe(itemId);

            if (HVPack.isCustomValue(itemId)) {
                sourceBtn.style.display = 'none';
                originalSign.innerText = 'Custom value';
                originalSign.style.display = 'block';
            } else if (HVPack.hasCustomIcon(itemId)) {
                sourceBtn.style.display = 'none';
                originalSign.innerText = 'Custom icon';
                originalSign.style.display = 'block';
            } else if (lookup(iconSources, itemId) === "ai") {
                sourceBtn.style.display = 'none';
                originalSign.innerText = 'AI-generated icon';
                originalSign.style.display = 'block';
            } else if (lookup(iconSources, itemId)) {
                sourceBtn.style.display = 'block';
                originalSign.style.display = 'none';
            } else {
                sourceBtn.style.display = 'none';
                originalSign.innerText = 'Source not provided';
                originalSign.style.display = 'block';
            }
        }


        // the tab and the history say what the page is about
        if (itemId) document.title = (type === 'ideology' ? itemId : titleEl.innerText.charAt(0) + titleEl.innerText.slice(1).toLowerCase()) + ' - HyperValues';

        // opened from a link (a new tab, a shared address) there is no page to go back to: go to the results
        (function () {
            const back = document.getElementById('back-btn');
            let hasPage = true;
            try {
                const sameSite = !!document.referrer && new URL(document.referrer).origin === location.origin;
                hasPage = sameSite && window.history.length > 1;
            } catch (e) { /* keep the browser's Back */ }
            if (!hasPage && back) back.onclick = () => { location.href = 'results.html'; };
        })();

        // The link of this item: it holds the item inside itself (link.html shows it, and adds it to "My links")
        (function () {
            const code = itemId ? (type === 'ideology' ? lookup(labelCodes, itemId) : lookup(valueCodes, itemId)) : null;
            const origin = itemId ? (type === 'ideology' ? lookup(labelOrigin, itemId) : lookup(valueOrigin, itemId)) : null;
            const extension = HV_EXTENSIONS.find(item => item.url === origin);
            // when the browser does not let the link be copied, it is shown where it can be selected
            const showLink = link => {
                let field = document.getElementById('copy-link-field');
                if (!field) {
                    field = document.createElement('input');
                    field.id = 'copy-link-field';
                    field.className = 'hv-input';
                    field.readOnly = true;
                    field.setAttribute('aria-label', 'Link');
                    field.onfocus = () => field.select();
                    document.getElementById('copy-link-btn').after(field);
                }
                field.value = link;
                field.focus();
            };
            if (code) {
                const button = document.getElementById('copy-link-btn');
                button.style.display = '';
                button.onclick = () => {
                    const link = new URL('link.html', location.href).href + '#' + code;
                    const done = () => { button.textContent = 'Link copied'; setTimeout(() => { button.textContent = 'Copy link'; }, 1800); };
                    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(link).then(done, () => showLink(link));
                    else showLink(link);
                };
            }
            const from = document.getElementById('original-work-sign');
            if (extension && type === 'ideology') { from.innerText = 'From the extension ' + extension.name; from.style.display = 'block'; }
        })();

        // ---------------------------------------------------------------------------
        // Ideology page: the values its definition mentions, by category, each with the ideology's stance
        // from -1 (it opposes the value) to +1 (it matches it), ringed by how they compare with your values
        // ---------------------------------------------------------------------------
        function buildViewer(label) {
            const viewer = document.getElementById('ideology-viewer');
            const answers = HV.loadAnswers();
            // rings only when opened from the results page (the link carries compare=1)
            const hasResults = urlParams.get('compare') === '1' && categories.some(cat => answers[cat]);

            const stances = HV.stancesByCategory(label);
            const order = HV.valueOrder(label);
            if (!Object.keys(stances).length) return;


            const list = document.createElement('div');
            list.id = 'values-container';
            list.className = 'category-list';
            viewer.appendChild(list);
            viewer.style.display = 'flex';

            function ringText(answered, value) {
                if (!answered) return 'No value of yours in this category';
                const chosen = answered.find(item => item.value === value);
                return chosen ? `You gave this ${HV.signed(chosen.agree)}` : 'Not among your values';
            }

            categories.forEach(cat => {
                const section = document.createElement('div');
                section.className = 'category-section';
                const title = document.createElement('h2');
                title.className = 'category-title';
                title.textContent = categoryTitles[cat] || cat;
                const flex = document.createElement('div');
                flex.className = 'values-flex-container';

                // listed values first (matching to opposing), then the unlisted ones at 75% transparency
                const items = order[cat] || [];
                items.forEach(item => {
                    const value = item.value;
                    const tile = document.createElement('a');
                    tile.className = 'result-item';
                    tile.href = `description.html?id=${value}&cat=${cat}`;
                    tile.style.textDecoration = 'none';
                    tile.style.color = 'inherit';

                    const img = document.createElement('img');
                    img.src = HVPack.iconUrl(cat, value);
                    img.className = 'result-icon';
                    img.alt = '';
                    img.style.borderRadius = '50%';
                    img.onerror = () => { img.style.display = 'none'; };

                    const name = document.createElement('p');
                    name.className = 'result-text';
                    setName(name, HV.nameOf(cat, value));

                    tile.appendChild(img);
                    tile.appendChild(name);

                    const stance = document.createElement('p');
                    stance.className = 'result-agree';
                    stance.textContent = HV.signed(item.stance);
                    tile.appendChild(stance);

                    let hint = `${HV.nameOf(cat, value)}: this ideology ${item.stance > 0 ? 'matches' : 'opposes'} it (${HV.signed(item.stance)})`;
                    if (!item.listed) {
                        tile.classList.add('hv-set-aside');
                        hint = `${HV.nameOf(cat, value)}: its definition does not mention this value (the model guesses ${HV.signed(item.stance)})`;
                    }
                    if (hasResults) {                     // the ring works the same for listed and unlisted values
                        const score = HV.valueScore(value, answers, item.stance);
                        img.style.boxShadow = `0 0 0 3px var(--bg-color), 0 0 0 6px ${HV.ringColor(score)}`;
                        hint += `. ${ringText(answers[cat], value)}; fit ${HV.signed(score)}`;
                    }
                    tile.title = hint;
                    flex.appendChild(tile);
                });
                section.appendChild(title);
                section.appendChild(flex);
                list.appendChild(section);
            });
            fitNames(list);
        }

        // opened from the list of your values: a slider from -1 to +1 and a button to remove the value
        if (itemId && type !== 'ideology' && urlParams.get('edit') === '1') {
            const answers = HV.loadAnswers();
            const list = answers[category] || [];
            const item = list.find(entry => entry.value === itemId);
            if (item) {
                const holder = document.getElementById('value-edit');
                holder.style.display = 'flex';
                holder.appendChild(makeSlider(item.agree, value => {
                    item.agree = value;
                    HV.saveAnswers(answers);
                }));

                const remove = document.getElementById('remove-value-btn');
                remove.style.display = '';
                remove.onclick = () => {
                    list.splice(list.indexOf(item), 1);
                    if (!list.length) delete answers[category];
                    HV.saveAnswers(answers);
                    window.location.href = `results.html#cat-${category}`;
                };
                document.getElementById('back-btn').innerText = 'Done';
            }
        }
    
