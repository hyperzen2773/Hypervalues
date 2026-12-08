        const container = document.getElementById('values-container');
        const searchItems = [], searchGroups = [];

        for (const category of categories) {
            const section = document.createElement('div');
            section.className = 'category-section';

            const title = document.createElement('h2');
            title.className = 'category-title';
            title.innerText = categoryTitles[category] || category;
            
            section.appendChild(title);

            const flexContainer = document.createElement('div');
            flexContainer.className = 'values-flex-container';

            for (const id in resultsMapping[category]) {
                const wrapper = document.createElement('a');
                wrapper.className = 'result-item'; 
                wrapper.href = `description.html?id=${id}&cat=${category}`;
                wrapper.style.textDecoration = 'none';
                wrapper.style.color = 'inherit';

                const img = document.createElement('img');
                img.src = HVPack.iconUrl(category, id);
                img.className = 'result-icon'; 
                img.alt = '';

                const name = document.createElement('p');
                setName(name, resultsMapping[category][id]);
                name.className = 'result-text'; 

                wrapper.appendChild(img);
                wrapper.appendChild(name);
                wrapper.dataset.find = resultsMapping[category][id].toLowerCase();
                searchItems.push(wrapper);
                flexContainer.appendChild(wrapper);
            }

            section.appendChild(flexContainer);
            container.appendChild(section);
            searchGroups.push(section);
        }
        hvAddSearch(container, searchItems, searchGroups);
    
