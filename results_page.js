        let answers = HV.loadAnswers();

        const byId = id => document.getElementById(id);
        // the strip at the top: one line, the icons with their names, moved sideways when there are more than fit
        const iconbar = byId('iconbar');
        const barItems = {
            home: HVUI.barItem('home', 'Menu', () => { location.href = 'index.html'; }),
            download: HVUI.barItem('download', 'Download', () => openDownload()),
            clear: HVUI.barItem('trash', 'Clear'),
            explore: HVUI.barItem('map', 'Explore'),
            discord: HVUI.barItem(null, 'Discord', null, { href: 'https://discord.gg/Ba9Av3WSeG', img: 'discord.svg' })
        };
        barItems.home.id = 'home-button';
        barItems.download.id = 'download-button';
        barItems.clear.id = 'clear-button';
        barItems.explore.id = 'explore-button';
        barItems.discord.id = 'discord-link';
        [barItems.home, barItems.download, barItems.discord, barItems.clear, barItems.explore].forEach(item => iconbar.appendChild(item));
        barItems.download.style.display = 'none';
        barItems.clear.style.display = 'none';
        HVCustomBar.add(iconbar);

        // what a category shows is folded and unfolded with its title; a category with no values starts folded
        let folded = {};
        try { folded = JSON.parse(localStorage.getItem('hvFolded') || '{}') || {}; } catch (e) { folded = {}; }
        const saveFolded = () => { try { localStorage.setItem('hvFolded', JSON.stringify(folded)); } catch (e) { /* no storage */ } };

        function makeTile(href, title) {
            const tile = document.createElement('a');
            tile.className = 'result-item';
            tile.href = href;
            tile.style.textDecoration = 'none';
            tile.style.color = 'inherit';
            if (title) tile.title = title;
            return tile;
        }

        function renderLists() {
            const container = byId('values-container');
            container.innerHTML = '';

            categories.forEach(category => {
                const section = document.createElement('div');
                section.className = 'category-section';
                section.id = `cat-${category}`;

                const title = document.createElement('h2');
                title.className = 'category-title hv-foldable';
                const fold = document.createElement('button');
                fold.type = 'button';
                fold.className = 'hv-fold';
                fold.innerHTML = HVUI.svg('down');
                fold.setAttribute('aria-label', categoryTitles[category] || category);
                const heading = document.createElement('span');
                heading.textContent = categoryTitles[category] || category;
                title.appendChild(fold);
                title.appendChild(heading);
                section.appendChild(title);

                const flex = document.createElement('div');
                flex.className = 'values-flex-container';
                const list = answers[category];

                (list || []).slice().sort((a, b) => b.agree - a.agree).forEach(item => {
                    const tile = makeTile(`description.html?id=${item.value}&cat=${category}&edit=1`,
                        `${HV.nameOf(category, item.value)}: ${HV.signed(item.agree)}`);

                    const img = document.createElement('img');
                    img.src = HVPack.iconUrl(category, item.value);
                    img.className = 'result-icon';
                    img.alt = '';
                    img.style.borderRadius = '50%';
                    img.style.boxShadow = `0 0 0 3px var(--bg-color), 0 0 0 6px ${HV.ringColor(item.agree)}`;
                    img.onerror = () => { img.style.display = 'none'; };

                    const name = document.createElement('p');
                    name.className = 'result-text';
                    setName(name, HV.nameOf(category, item.value));

                    const agree = document.createElement('p');
                    agree.className = 'result-agree';
                    agree.textContent = HV.signed(item.agree);

                    tile.appendChild(img);
                    tile.appendChild(name);
                    tile.appendChild(agree);
                    flex.appendChild(tile);
                });

                const add = makeTile(`${HVPack.isCustom() ? 'pick' : 'quiz'}.html?cat=${category}`);
                const circle = document.createElement('div');
                circle.className = 'result-icon result-none add-icon';
                const label = document.createElement('p');
                label.className = 'result-text';
                label.textContent = 'Add new value';
                add.appendChild(circle);
                add.appendChild(label);
                flex.appendChild(add);

                section.appendChild(flex);
                const hasValues = !!(list && list.length);
                const startsFolded = location.hash === `#cat-${category}` ? false : (category in folded ? folded[category] : !hasValues);
                section.classList.toggle('hv-collapsed', startsFolded);
                fold.setAttribute('aria-expanded', String(!startsFolded));
                title.onclick = () => {
                    const now = section.classList.toggle('hv-collapsed');
                    folded[category] = now;
                    saveFolded();
                    fold.setAttribute('aria-expanded', String(!now));
                };
                container.appendChild(section);
            });
        }

        // Best match and the next closest matches (scoring lives in scoring.js)
        function renderResults() {
            const panel = byId('results-panel');
            const labelDiv = byId('label');
            const closestSection = byId('closest-section');
            const closestList = byId('closest-list');
            labelDiv.innerHTML = '';
            closestList.innerHTML = '';
            closestSection.style.display = 'none';

            const touched = categories.some(category => answers[category]);
            panel.style.display = touched ? '' : 'none';
            byId('clear-button').style.display = touched ? '' : 'none';
            byId('download-button').style.display = touched ? '' : 'none';
            if (!touched) return;

            const ranked = HV.closestIdeologies(answers, null, 1 + HV.CLOSEST_COUNT);
            const best = ranked[0];
            const closestMatches = ranked.slice(1);

            labelDiv.className = 'label-bubble';
            labelDiv.style.backgroundColor = best ? (labelColors[best.label] || '#7a7a7a') : '#7a7a7a';
            hvPaintInk(labelDiv, best ? labelColors[best.label] : null);

            if (best) {
                const labelLink = document.createElement('a');
                labelLink.href = `description.html?id=${encodeURIComponent(best.label)}&type=ideology&compare=1`;
                labelLink.style.cssText = 'color: inherit; text-decoration: none; display: block;';
                labelLink.title = `Probability ${HV.percent(best.probability)}`;
                const labelName = document.createElement('span');
                setName(labelName, best.label);
                const labelScore = document.createElement('span');
                labelScore.className = 'label-score';
                labelScore.textContent = `(${HV.percent(best.probability)})`;
                labelLink.append(labelName, ' ', labelScore);
                labelDiv.appendChild(labelLink);

            } else {
                setName(labelDiv, 'No match');
            }

            if (closestMatches.length > 0) {
                closestSection.style.display = 'flex';
                closestMatches.forEach((match, index) => {
                    const color = (labelColors[match.label] || '#7a7a7a').slice(0, 7);

                    // Same look as the original "Next closest match": an outlined bubble in the ideology's color
                    const pill = document.createElement('a');
                    pill.className = 'closest-pill';
                    pill.href = `description.html?id=${encodeURIComponent(match.label)}&type=ideology&compare=1`;
                    hvPaintPill(pill, color);
                    pill.title = `Probability ${HV.percent(match.probability)}`;

                    const rank = document.createElement('span');
                    rank.className = 'cp-rank';
                    rank.textContent = `${index + 1}.`;
                    const name = document.createElement('span');
                    name.className = 'cp-name';
                    setName(name, match.label);
                    const score = document.createElement('span');
                    score.className = 'cp-score';
                    score.textContent = `(${HV.percent(match.probability)})`;

                    pill.append(rank, ' ', name, ' ', score);
                    closestList.appendChild(pill);
                });
            }
        }

        function render() {
            renderLists();
            renderResults();
            fitNames();
        }

        // Download opens a page with a row for each size; a tap on a row makes the pictures at that size
        function closeDownload() {
            const page = byId('download-page');
            if (page.style.display === 'none') return;
            page.style.display = 'none';
            HVUI.lockScroll(false);
            byId('download-button').focus();
        }
        function openDownload() {
            const rows = byId('download-rows');
            rows.textContent = '';
            [1, 2, 3].forEach(scale => {
                const row = document.createElement('button');
                row.type = 'button';
                row.className = 'hv-page-row';
                const size = Object.keys(HVImage.SIZES).map(kind => `${HVImage.SIZES[kind].w * scale} \u00d7 ${HVImage.SIZES[kind].h * scale}`).join('  \u00b7  ');
                row.innerHTML = '<strong></strong><span></span>';
                row.firstChild.textContent = scale + 'x';
                row.lastChild.textContent = size;
                row.onclick = () => { closeDownload(); runDownload(scale); };
                rows.appendChild(row);
            });
            if (byId('download-page').style.display === 'none') HVUI.lockScroll(true);
            byId('download-page').style.display = '';
            byId('download-close').focus();
        }
        byId('download-close').innerHTML = HVUI.svg('up');
        byId('download-close').onclick = closeDownload;
        document.addEventListener('keydown', event => { if (event.key === 'Escape') closeDownload(); });
        async function runDownload(wanted) {
            const button = byId('download-button');
            button.disabled = true;
            button.style.opacity = '0.5';
            try {
                const used = await HVImage.download(answers, wanted);
                if (Object.keys(used).some(kind => used[kind] < wanted)) {
                    const saved = Object.keys(used)
                        .map(kind => `${kind} ${HVImage.SIZES[kind].w * used[kind]} \u00d7 ${HVImage.SIZES[kind].h * used[kind]}`)
                        .join(', ');
                    HVUI.toast(`This browser cannot make every picture ${wanted}x bigger. Saved: ${saved}.`, true);
                }
            } catch (e) {
                HVUI.toast('The image could not be created in this browser.', true);
            }
            button.style.opacity = '';
            button.disabled = false;
        }

        // the second tap clears (the icon turns into a check mark in between), as a dialog of the browser may be blocked
        HVUI.arm(byId('clear-button'), 'trash', () => {
            HVX.keep(answers);
            answers = {};
            HV.clearAnswers();
            render();
        });

        // Explore takes the place of the lists of values while it is open; a link (?r=...) opens it on someone else's values
        HVExplore.mount(byId('explore-panel'));
        let exploring = false;
        function setExplore(on) {
            exploring = on;
            byId('values-container').style.display = on ? 'none' : '';
            byId('explore-panel').style.display = on ? '' : 'none';
            byId('explore-button').classList.toggle('hv-on', on);
            if (on) HVExplore.open(); else { answers = HV.loadAnswers(); render(); }
        }
        byId('explore-button').onclick = () => setExplore(!exploring);
        const sharedCode = new URLSearchParams(location.search).get('r');
        if (sharedCode) {
            document.body.classList.add('hv-shared');
            exploring = true;
            byId('explore-panel').style.display = '';
            HVExplore.openShared(sharedCode);
        }
        render();

        // after adding a value, the page opens at that category
        if (location.hash.indexOf('#cat-') === 0) {
            const target = document.getElementById(location.hash.slice(1));
            if (target) target.scrollIntoView();
        }

        // coming back with the browser's back button can show an old copy of the page
        window.addEventListener('pageshow', event => {
            if (event.persisted) {
                answers = HV.loadAnswers();
                render();
            }
        });
    
