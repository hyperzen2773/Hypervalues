#!/usr/bin/env node
/*
 * Adds one more value to the Philosophy category: Post-Structuralism.
 * Run from the project root:  node tools/add_post_structuralism.js
 *
 * What it does
 *   1. Registers "Post-Structuralism" in resultsMapping.philosophy, with a description and an "ai" icon source
 *      (the icon itself is not made here: put icons/philosophy/post_structuralism.svg in place).
 *   2. Adds an answer to the question "What is the most reliable foundation for acquiring and evaluating knowledge?"
 *      (node p_know) that leads to the value.
 *   3. Gives ideologies a stance on the value, from -1 (the ideology opposes it) to +1 (it matches it), in data.js
 *      (ideologyScores) and in ideology_scores.json. Only clear stances are stored (see SCORES): the value is closest to
 *      the post-left and post-anarchist currents, and clearly opposed by theocratic, fascist, technocratic and
 *      orthodox-communist ideologies. Every other ideology is left to the model's estimate from similar ideologies.
 *
 * To change a stance, edit its row in SCORES below and run the script again (safe to re-run).
 * data.js, questions_tree.json and ideology_scores.json are backed up first (*.backup-poststructuralism-<time>).
 */
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = process.cwd();
const dataPath = path.join(root, "data.js");
const scoresPath = path.join(root, "ideology_scores.json");
const treePath = path.join(root, "questions_tree.json");
for (const f of [dataPath, scoresPath, treePath]) if (!fs.existsSync(f)) { console.error("Not found: " + f + " (run from the project root)"); process.exit(1); }

const CATEGORY = "philosophy";
const ID = "post_structuralism";
const NAME = "Post-Structuralism";
const MIN_STANCE = 0.6;
const DESCRIPTION =
  "A current of thought, associated with Foucault, Derrida and Deleuze, holding that meaning, truth and identity are not fixed or given " +
  "but produced by language, power and shifting social structures. It reads texts and institutions for the hidden hierarchies and " +
  "exclusions behind them, distrusts universal systems and claims to neutral objectivity, and treats the self as made rather than found.";
const QUESTION = "Meaning and truth are not fixed: they are produced by language, power and changing social structures, so every claim and category should be questioned";
const QUESTION_NODE = "p_know";

// stance of each ideology on Post-Structuralism, from -1 to +1 (ideologies not listed here are left unchanged)
const SCORES = {
  "Post-Anarchism": 1,
  "Post-left": 1,
  "Nihilist Anarchism": 0.7,
  "Insurrectionary Anarchism": 0.6,
  "Anarcho-Primitivism": 0.6,
  "National Syndicalism": -0.65,
  "National Collectivism": -0.65,
  "Brazilian Integralism": -0.7,
  "Red Toryism": -0.7,
  "Falangism": -0.75,
  "Cosmist Vanguardism": -0.75,
  "Putinism": -0.8,
  "Stalinism": -0.8,
  "Techno-Neoliberalism": -0.85,
  "Fabian Socialism": -0.85,
  "Yarvinism": -0.85,
  "Neo-Bolshevism": -0.85,
  "Italian Fascism": -0.9,
  "Legionarianism": -0.9,
  "Clerical Fascism": -0.9,
  "Rexism": -0.9,
  "Integralism": -0.9,
  "Carlism": -0.9,
  "Theocratic Distributism": -0.9,
  "Clerical Monarchism": -0.9,
  "Developmental Theocracy": -0.9,
  "Mladorossism": -0.9,
  "Clerical Conservatism": -0.9,
  "Cybernetic Socialism": -0.9,
  "American Technocracy": -0.9,
  "Cyber-Communism": -0.9,
  "Cybersyn Socialism": -0.9,
  "World State Fordism": -0.9,
  "Gileadism": -0.9,
  "One State Benefactorism": -0.9,
  "Russian Imperial Cult": -0.9,
  "National Radicalism": -0.9,
};

// ---------------------------------------------------------------------------------------------
function findDeclaration(source, name) {
  const match = new RegExp("\\bconst\\s+" + name + "\\s*=").exec(source);
  if (!match) throw new Error('Could not find "const ' + name + ' =" in data.js');
  const exprStart = source.indexOf("=", match.index) + 1;
  let quote = null, escaped = false, lineComment = false, blockComment = false, depth = 0, end = -1;
  for (let i = exprStart; i < source.length; i++) {
    const c = source[i], n = source[i + 1];
    if (lineComment) { if (c === "\n") lineComment = false; continue; }
    if (blockComment) { if (c === "*" && n === "/") { blockComment = false; i++; } continue; }
    if (quote) { if (escaped) escaped = false; else if (c === "\\") escaped = true; else if (c === quote) quote = null; continue; }
    if (c === "/" && n === "/") { lineComment = true; i++; continue; }
    if (c === "/" && n === "*") { blockComment = true; i++; continue; }
    if (c === "'" || c === '"' || c === "`") { quote = c; continue; }
    if (c === "{" || c === "[" || c === "(") depth++;
    else if (c === "}" || c === "]" || c === ")") depth--;
    else if (c === ";" && depth === 0) { end = i + 1; break; }
  }
  if (end < 0) throw new Error('Could not find the end of "' + name + '"');
  return { start: match.index, end, value: vm.runInNewContext("(" + source.slice(exprStart, end - 1).trim() + ")") };
}
function fail(msg) { console.error("STOPPED: " + msg); process.exit(1); }
const parse = s => String(s || "").split("|").filter(Boolean);
const withoutValue = s => parse(s).filter(p => !p.startsWith(ID + ":")).join("|");
const fmt = v => (Number.isInteger(v) ? String(v) : String(Number(v.toFixed(2))));
const rebuild = (base, v) => [withoutValue(base), ...(Math.abs(v) >= MIN_STANCE ? [ID + ":" + fmt(v)] : [])].filter(Boolean).join("|");

let source = fs.readFileSync(dataPath, "utf8");
const jsonScores = JSON.parse(fs.readFileSync(scoresPath, "utf8"));
const tree = JSON.parse(fs.readFileSync(treePath, "utf8"));
const known = findDeclaration(source, "ideologyScores").value;
const registry = findDeclaration(source, "resultsMapping").value;
if (!registry[CATEGORY]) fail('category "' + CATEGORY + '" not found in resultsMapping');
if (!tree[CATEGORY]) fail('category "' + CATEGORY + '" not found in questions_tree.json');
for (const [cat, vals] of Object.entries(registry)) if (cat !== CATEGORY && ID in vals) fail(ID + " already exists in " + cat);
for (const name of Object.keys(SCORES)) {
  if (!(name in known)) { console.log("Skipped (not in your ideologies): " + name); delete SCORES[name]; continue; }
  if (!(SCORES[name] >= -1 && SCORES[name] <= 1)) fail("bad value for " + name);
}

function rewrite(name, mutate) {
  const d = findDeclaration(source, name);
  const value = mutate(d.value) || d.value;
  source = source.slice(0, d.start) + "const " + name + " = " + JSON.stringify(value, null, 4) + ";" + source.slice(d.end);
}
rewrite("resultsMapping", v => { v[CATEGORY][ID] = NAME; });
rewrite("iconSources", v => { if (!(ID in v)) v[ID] = "ai"; });
rewrite("ideologyScores", v => { for (const name of Object.keys(SCORES)) v[name] = rebuild(v[name], SCORES[name]); });
for (const name of Object.keys(SCORES)) {
  if (!jsonScores[name]) fail("ideology missing in ideology_scores.json: " + name);
  jsonScores[name].s = rebuild(jsonScores[name].s, SCORES[name]);
}
{
  const d = findDeclaration(source, "descriptions");
  let body = source.slice(d.start, d.end);
  body = body.replace(new RegExp('\\n[ \\t]*"' + ID + '":[^\\n]*'), "");
  const close = body.lastIndexOf("}");
  let head = body.slice(0, close).replace(/\s+$/, "");
  if (!head.endsWith(",") && !head.endsWith("{")) head += ",";
  source = source.slice(0, d.start) + head + "\n    " + JSON.stringify(ID) + ": " + JSON.stringify(DESCRIPTION) + "\n" + body.slice(close) + source.slice(d.end);
}

// question tree: one more answer on the knowledge question
{
  const nodes = tree[CATEGORY];
  const node = nodes.find(n => n.id === QUESTION_NODE);
  if (!node || !Array.isArray(node.options)) fail("question node " + QUESTION_NODE + " not found in " + CATEGORY);
  const existing = node.options.findIndex(o => o.next === ID);
  const option = { text: QUESTION, next: ID };
  if (existing >= 0) node.options[existing] = option; else node.options.push(option);
  if (!nodes.some(n => n.id === ID)) nodes.push({ id: ID });
}

// check before writing anything
const ctx = {};
vm.createContext(ctx);
try { vm.runInContext(source.replace(/^const /gm, "var "), ctx); } catch (e) { fail("data.js would not run: " + e.message); }
if (ctx.resultsMapping[CATEGORY][ID] !== NAME || ctx.descriptions[ID] !== DESCRIPTION) fail(ID + " not registered");

const stamp = new Date().toISOString().replace(/[:.]/g, "-");
for (const f of [dataPath, scoresPath, treePath]) fs.copyFileSync(f, f + ".backup-poststructuralism-" + stamp);
fs.writeFileSync(dataPath, source, "utf8");
fs.writeFileSync(scoresPath, JSON.stringify(jsonScores, null, 2) + "\n", "utf8");
fs.writeFileSync(treePath, JSON.stringify(tree, null, 2) + "\n", "utf8");

const used = Object.values(SCORES).filter(v => Math.abs(v) >= MIN_STANCE).length;
console.log("Added " + NAME + " to " + CATEGORY + ". Ideologies with a stance: " + used + " (of " + Object.keys(known).length + ")");
console.log("Icon is not created: add icons/" + CATEGORY + "/" + ID + ".svg");
