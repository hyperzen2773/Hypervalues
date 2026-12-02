## What changes, and why

<!-- A few lines. Link the issue if there is one: Fixes #123 -->

## Checks

- [ ] `for f in tools/check_*.js; do node "$f" || break; done` passes
- [ ] If the quiz data changed: `node tools/report_blindspots.js` is not worse (or I say why below)
- [ ] If users see the change: there is an entry in `changelog.html` and the version of the pages is updated
- [ ] I changed only what this pull request is about

## Notes for the reviewer

<!-- What to look at, what you were unsure of -->
