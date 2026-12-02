// Prints the entry of one version from changelog.html, as Markdown, for the notes of a release:
//   node tools/release_notes.js 3.14.8
const fs = require('fs');
const path = require('path');
const version = (process.argv[2] || '').replace(/^v/, '');
const html = fs.readFileSync(path.join(__dirname, '..', 'changelog.html'), 'utf8');
const start = html.indexOf(`<h3>${version} `);
if (!version || start < 0) { console.error('No entry for version ' + version); process.exit(1); }
const end = html.indexOf('</ul>', start);
const section = html.slice(start, end);
const items = [...section.matchAll(/<li>([\s\S]*?)<\/li>/g)].map(m => '- ' + m[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim());
console.log(items.join('\n'));
