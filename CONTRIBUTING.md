# Contributing to HyperValues

Anyone can help. The site is plain HTML and JavaScript with no build step: open the files, change them, open `index.html` (or serve the folder, for example with `python3 -m http.server`).

## The ways to help

| You want to | Do this |
| --- | --- |
| Say that something is broken | Open an issue with **Something does not work** |
| Suggest a value or an ideology, or say that an ideology holds a wrong value | Open an issue in [hypervalues-core](https://github.com/hyperzen2773/hypervalues-core), or send a link made on the Link page |
| Add your own data | Make an extension and open an issue with **Send an extension**: a bot checks the link and lists it |
| Share what you made in Custom Pages | Open an issue with **Share a pack**. A bot reads the pack and says whether the site can open it |
| Change the code or the data | Fork the repository and open a pull request |

## Making a pack

Custom Pages has an editor (Edit, then Pack). A pack is one JSON file that adds, changes or removes values, ideologies, categories and questions. `tools/example_pack.json` shows the format. To test a pack before you share it:

```
node tools/validate_submission.js my_pack.json
```

## Running the checks

```
for f in tools/check_*.js; do node "$f" || break; done
node tools/report_blindspots.js --strict
python3 tools/check_definitions.py   # all of them need the core extension, see below
```

The same checks run on every pull request. A pull request also gets a report in the summary of its run: the files it changes, the version, where the quiz is weak, and the quality of the definitions.

## Where the data is

This repository has no values, ideologies or questions. They live in extensions (see [EXTENSIONS.md](./EXTENSIONS.md)); the project's own is [hypervalues-core](https://github.com/hyperzen2773/hypervalues-core), where each value and each ideology is a link in a text file. To add or fix a value, an ideology or a question, open a pull request or an issue there. To make an extension of your own, see EXTENSIONS.md and send the link of its file of links with **Send an extension**.

The tools of this repository check the code against the data of the core extension. Clone `hypervalues-core` next to this repository (or into `./core`), or set `HV_LINKS=path/to/links.txt` to use another extension.

## Rules for changes to the site

- If the change is for users, add an entry on top of `changelog.html` and update the version shown in the pages.
- Change only what the pull request is about.

## Automation of this repository

- `check`: runs all the checks on each push and pull request.
- `pr-report`: a report in the summary of each pull request.
- `labeler`: labels a pull request by the files it changes.
- `pack-submission`: reads a pack pasted in an issue and answers with the result.
- `extension-intake`: reads the file of links of an extension sent in an issue, checks every link, and lists it in `registry.json` as not reviewed.
- `welcome`: greets a first issue or pull request.
- `stale`: marks and closes what nobody has touched for a long time.
- `release`: a tag such as `v3.14.8` makes a release with the notes of that version from `changelog.html`.
- `sync-labels`: keeps the labels the same as `.github/labels.yml`.

## License

HyperValues is under [CC BY-NC-SA 4.0](./LICENSE). What you contribute is under the same license.
