# Extensions

HyperValues has no data of its own. Its values, ideologies, categories and questions come from **extensions**. An extension is **a text file with one link on each line**, and each link holds one thing inside itself (a value, a picture, an ideology ...) the way a shared pack does: nothing is stored anywhere but in the links. The link of an extension is the address of its file. People choose the extensions they want on the Extensions page, and they can use several together. The project's own data is an extension too ([hypervalues-core](https://github.com/hyperzen2773/hypervalues-core)), and it is not chosen for anyone.

## For people who use the site

- Open **Extensions** from the menu. Choose from the list, or paste a link.
- A link like `extensions.html?add=<link>` opens the page with that extension offered.
- Adding an extension downloads its file once and reads every link in it. Your browser keeps what they hold (in IndexedDB, which has room for a lot), so pages never wait for the network. **Update** downloads the file again. If some links cannot be read, the rest is kept and the page tells you.
- **Copy link** on the page of a value or an ideology gives the link of that one thing. Whoever opens it (on the **Link** page) sees what it holds and can **Add to my links**, a small extension that lives only in the browser.
- When two extensions give the same value id or the same ideology name, the Extensions page lists it as a **conflict**. Until you decide, the first extension in your list wins. You can use one of them, or keep both (the later one gets a new id or a name with the extension in brackets, and that extension's own ideologies and questions go on pointing at it). Your decisions are kept.
- When you remove an extension, answers to its values stay in the browser and are used again if you add it back.
- An extension is only data: every link is checked when it is read, its texts are shown as text, links must be https, and a picture is an SVG that is cleaned first. Still, only add links you trust: the site that holds the file can see your address.

## For people who make an extension

1. Make the links. On the **Link** page paste the JSON of a thing (it has a `kind`, below) and copy the link it gives. Or use the code of the site from a script: `require('./tools/linkkit')` gives `HVItems.encode(kind, data)`.
2. Put the links in a text file, one on each line. The first must be of kind `extension`. Lines that are empty or start with `#` are ignored. A line may be the whole address (`https://.../link.html#CODE`) or only the `CODE`; only what is after the `#` is read, so a line stays valid if the site moves.
3. Put the file where it has an https address that allows other sites to read it (CORS). `raw.githubusercontent.com` does.
4. Check it: paste its address on the Extensions page, or `node tools/extension_intake.js` (it reads a text with the address in it).
5. To have it listed on the Extensions page, open an issue with **Send an extension**. A bot reads every link and lists it as *not reviewed* within a minute. The people of the project may later mark it *reviewed*.
6. To give a single link to the project, open an issue with **Send a link** in `hypervalues-core`. The bot adds it to `community.txt`.

### The kinds of links, and what each holds

| kind | fields | what it is |
| --- | --- | --- |
| `extension` | `name`, `description`, `author`, `license`, `homepage` | The first link of a file. |
| `category` | `id`, `title` | A category. The same id in two extensions is one category with the values of both; the title is the first one. |
| `value` | `id`, `category`, `name`, `definition`, `source` | A value. `id` has letters, digits and `_`, and starts with a letter; it is the id the value has everywhere (answers, packs, other extensions). `source` is empty, `ai` or an https link to where the picture comes from. |
| `icon` | `value` (an id), `svg` | The picture of a value, as SVG text. It is cleaned (scripts, event handlers and links are dropped). Without a picture a gray circle with the first letter is shown. |
| `ideology` | `name`, `group`, `color`, `definition`, `stances`, `keys` | An ideology. `stances` goes from -1 (opposes) to 1 (matches), by value id, and may name a value of another extension; it counts only if that extension is chosen. `keys` (optional) are the old value combinations; without them the ideology is found only by its stances. |
| `questions` | `category`, `questions` | All the questions of a category: a list; the first is where the quiz starts. A question is `{ "id", "text", "options": [ { "text", "next" } ] }`, where `next` is another question or a value (what the person gets). A value does not need its own entry. |
| `question` | `category`, `question` | One question, added to the questions of its category (after those already there). |
| `order` | `groups` | `[ { "name", "ideologies": [ names ] } ]`: the order of the groups and of the ideologies in them. Without it, the order of the lines. |
| `description` | `name`, `text` | The text of a value or an ideology, or of another name (it replaces the one that came with it). |
| `stance` | `ideology` (a name), `value` (an id), `score` | Changes one stance of an ideology of the same extension; 0 takes it away. |
| `collection` | `codes` | Other links, as one link (a line may stand for many). |

The order of the lines is the order the site shows things in.

### How extensions are put together

- Ids are not changed. Two different links for one value id, or one ideology name, are a conflict that the person decides (above).
- The same link in two extensions is one item.
- If more than one extension has questions for a category, the quiz of that category first asks which set to answer.

## The project's extensions and the list

- `hypervalues-core` has `links.txt` (the project's data) and `community.txt` (links that people sent in, not read by the project). Its tools turn the links into readable files and back, and the pull requests get a readable list of what they change.
- `registry.json` in the site's repository is the list on the Extensions page. An extension sent with **Send an extension** is added by a bot as `unreviewed`; the people of the project change it to `reviewed` after reading it. Nothing in the list is chosen by default.
