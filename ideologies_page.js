        const container = document.getElementById('ideologies-container');
        const searchItems = [], searchGroups = [];

        for (const groupName in ideologyGroups) {
            const section = document.createElement('div');
            section.className = 'category-section';

            const title = document.createElement('h2');
            title.className = 'category-title';
            title.innerText = groupName;
            section.appendChild(title);

            const flexContainer = document.createElement('div');
            flexContainer.className = 'values-flex-container';

            ideologyGroups[groupName].forEach(name => {
                const bubble = document.createElement('a');
                bubble.className = 'label-bubble';
                bubble.href = `description.html?id=${encodeURIComponent(name)}&type=ideology`;
                setName(bubble, name);
                
                bubble.style.backgroundColor = labelColors[name] || "#7a7a7a";
                hvPaintInk(bubble, labelColors[name]);
                bubble.style.textDecoration = 'none';
                bubble.style.fontSize = "1.1rem";
                bubble.style.margin = "8px";
                bubble.style.padding = "10px 25px";

                bubble.dataset.find = name.toLowerCase();
                searchItems.push(bubble);
                flexContainer.appendChild(bubble);
            });

            section.appendChild(flexContainer);
            container.appendChild(section);
            searchGroups.push(section);
        }
        hvAddSearch(container, searchItems, searchGroups);
    
