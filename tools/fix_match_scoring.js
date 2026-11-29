#!/usr/bin/env node
/*
 * Make the result consistent for people who answer few values and for people who answer many.
 * Run from the project root:  node tools/fix_match_scoring.js
 *
 * What it changes
 *   scoring.js     - the guess for values an ideology does not list is trusted less (guessScale 0.25 -> 0.10), and the
 *                    epsilon softening starts at 20 answers instead of 10 (epsilonKnee 10 -> 20); the ranking itself is
 *                    still the same Bayesian model. New: every ranked item gets `match`, a 0-1 number saying how well your
 *                    answers agree with the ideology's own stances (see matchPercent). `probability` is left as it was.
 *   results.html,
 *   share_image.js - the percentage shown is `match` instead of `probability`, so it no longer shrinks to 2% when
 *                    your answers are spread over many ideologies.
 * Safe to re-run. Nothing is written unless every change can be made. Backups: *.backup-match-<time>.
 */
const fs = require("fs");
const path = require("path");
const root = process.cwd();

function read(name) {
  const p = path.join(root, name);
  if (!fs.existsSync(p)) throw new Error(`Not found: ${name} (run this from the project root)`);
  return { p, name, text: fs.readFileSync(p, "utf8") };
}
const scoring = read("scoring.js");
const results = read("results.html");
const share = fs.existsSync(path.join(root, "share_image.js")) ? read("share_image.js") : null;

const problems = [];
function replaceOnce(file, from, to, label, alreadyDone) {
  if (alreadyDone && alreadyDone(file.text)) return;
  const at = file.text.indexOf(from);
  if (at < 0) { problems.push(`${file.name}: could not find "${label}"`); return; }
  if (file.text.indexOf(from, at + 1) >= 0) { problems.push(`${file.name}: "${label}" appears more than once`); return; }
  file.text = file.text.slice(0, at) + to + file.text.slice(at + from.length);
}

// ---- scoring.js ----
replaceOnce(scoring,
  "guessScale: 0.25, guessWidth: 0.6, epsilonKnee: 10 };",
  "guessScale: 0.1, guessWidth: 0.6, epsilonKnee: 20 };",
  "BAYES numbers", t => t.includes("guessScale: 0.1, guessWidth: 0.6, epsilonKnee: 20"));

replaceOnce(scoring,
  "where m is how many values you answered and m0 = 10: with 10",
  "where m is how many values you answered and m0 = 20: with 20",
  "comment about m0", t => t.includes("and m0 = 20: with 20"));

replaceOnce(scoring,
  "// The number shown is each ideology's probability: its likelihood divided by the sum over all ideologies, with equal chances\n" +
  "// to start with. It is relative to the other ideologies: answers that fit none of them still give the best one a share.\n",
  "// The number shown is each ideology's match (see matchPercent): how well your answers agree with its own stances, 0 to 100%.\n" +
  "// It does not depend on how many other ideologies fit, so it stays meaningful whether you answered a few values or many.\n" +
  "// The ranking itself is still by likelihood; `probability` (the likelihood divided by the sum over all ideologies) is kept.\n",
  "header comment about the number shown", t => t.includes("The number shown is each ideology's match"));

const matchFunction =
`    // How well your answers agree with one ideology's own stances, 0 to 1. Over the values you answered that the ideology
    // lists: 1 - |your answer - its stance| / 2, averaged and weighted by how strongly you answered (|answer|). That is then
    // discounted by how much of what you answered the ideology says nothing about: times (0.5 + 0.5 * the share of your
    // weighted answers that it lists). 0 if it lists none of them. A neutral answer (0) is not counted.
    function matchPercent(answers, label) {
        const stances = stancesOf[label] || {};
        let weighted = 0, listedWeight = 0, allWeight = 0;
        Object.keys(answers).forEach(cat => (answers[cat] || []).forEach(item => {
            const x = Math.max(-1, Math.min(1, Number(item.agree)));
            if (!Number.isFinite(x) || x === 0) return;
            const weight = Math.abs(x);
            allWeight += weight;
            const stance = stances[item.value];
            if (stance === undefined) return;
            listedWeight += weight;
            weighted += weight * (1 - Math.abs(x - stance) / 2);
        }));
        if (!allWeight || !listedWeight) return 0;
        return (weighted / listedWeight) * (0.5 + 0.5 * listedWeight / allWeight);
    }

`;
replaceOnce(scoring,
  "    // Every ideology, best first. rankScore: ln of the average likelihood; probability: its share among all\n" +
  "    // ideologies (equal chances to start with), 0 to 1\n" +
  "    function rankIdeologies(answers) {",
  matchFunction +
  "    // Every ideology, best first. rankScore: ln of the average likelihood; probability: its share among all\n" +
  "    // ideologies (equal chances to start with), 0 to 1; match: the number shown (see matchPercent), never higher\n" +
  "    // than the ideology above it, so the list reads in order\n" +
  "    function rankIdeologies(answers) {",
  "rankIdeologies", t => t.includes("function matchPercent("));

replaceOnce(scoring,
`        return rank
            .map(item => Object.assign(countsOf(answers, item.label), {
                key: item.label,
                label: item.label,
                rankScore: item.rankScore,
                probability: Math.exp(item.rankScore - best) / total
            }))
            .sort(compareItems);
    }`,
`        const ranked = rank
            .map(item => Object.assign(countsOf(answers, item.label), {
                key: item.label,
                label: item.label,
                rankScore: item.rankScore,
                probability: Math.exp(item.rankScore - best) / total
            }))
            .sort(compareItems);
        let ceiling = 1;
        ranked.forEach(item => {
            ceiling = Math.min(ceiling, matchPercent(answers, item.label));
            item.match = ceiling;
        });
        return ranked;
    }`,
  "the end of rankIdeologies", t => t.includes("item.match = ceiling"));

// ---- the pages that show the number ----
function pages(file) {
  if (!file) return;
  const before = file.text;
  file.text = file.text.replace(/HV\.percent\((\w+)\.probability\)/g, "HV.percent($1.match)")
                       .replace(/`Probability \$\{HV\.percent\(/g, "`Match ${HV.percent(");
  file.changed = file.text !== before;
  file.count = (before.match(/HV\.percent\(\w+\.probability\)/g) || []).length;
}
pages(results); pages(share);
if (results.count === 0 && !/HV\.percent\(\w+\.match\)/.test(results.text)) problems.push("results.html: no percentage display found to change");

if (problems.length) {
  console.error("Nothing was changed. Problems:\n - " + problems.join("\n - "));
  process.exit(1);
}
const stamp = "backup-match-" + new Date().toISOString().replace(/[:.]/g, "-");
let changed = 0;
for (const f of [scoring, results, share]) {
  if (!f) continue;
  if (fs.readFileSync(f.p, "utf8") === f.text) continue;
  fs.copyFileSync(f.p, `${f.p}.${stamp}`);
  fs.writeFileSync(f.p, f.text, "utf8");
  changed++;
  console.log(`Updated ${f.name}` + (f.count ? ` (${f.count} percentage display${f.count > 1 ? "s" : ""} now show the match)` : ""));
}
console.log(changed ? `Backups: *.${stamp}` : "Already up to date, nothing changed.");
