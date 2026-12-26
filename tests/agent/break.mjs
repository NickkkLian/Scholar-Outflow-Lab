// Proves that the tests of the assistant and of the relay can fail: one part taken out at a time, in a copy, and the
// tests have to turn red.   node tests/agent/break.mjs   Exit 0 only if every break is caught.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const BREAKS = [
  ['the guard is off', 'agent/guard.js', 'const good = !topic && !quantity && !claim;', 'const good = true;'],
  ['digits pass', 'agent/guard.js', '/\\p{N}/u, ', ''],
  ['number words pass', 'agent/guard.js', '/\\b(?:zero|two|three|', '/(?!)(?:zero|two|three|'],
  ['Chinese numerals pass', 'agent/guard.js', '/[〇零一二两三四五六七八九十百千万亿', '/[〇零百'],
  ['an unknown id passes', 'agent/guard.js', '!ids.every((m) => m.known) || ', ''],
  ['any count passes', 'agent/guard.js', '(_, n) => counts[unit].has(toNumber(n)), true);\n    keep', '() => true, true);\n    keep'],
  ['visa and odds pass', 'agent/guard.js', "VISA.test(words) ? 'visa' : TELLS_OWN_ODDS.test(words) ? 'personal' : null", 'null'],
  ['comparisons by the model pass', 'agent/claims.js', "return 'claim';", 'return null;'],
  ['advice passes', 'agent/claims.js', "return 'advice';", 'return null;'],
  ['a figure beside the wrong place passes', 'agent/claims.js', "&& near.cc !== f.origin.cc) return 'mismatch'", "&& near.cc !== f.origin.cc) return null"],
  ['an offer may say anything', 'agent/claims.js', "unnamed.replace(WHY_NO_ANSWER, ' ').replace(OFFERS.test(words) ? IN_OFFERS : /(?!)/g, ' ')", "OFFERS.test(words) ? '' : unnamed"],
  ['the name of a country is read as words', 'agent/claims.js', "(/\\p{Script=Han}/u.test(s[c.at]) ? '某' : 'x').repeat(c.to - c.at)", 's.slice(c.at, c.to)'],
  ['a limit of the atlas may say anything', 'agent/guard.js', 'const limit = LIMIT.test(words) &&', 'const limit = /not?\\b|没有|不/.test(words) &&'],
  ['too small is said of any place', 'agent/guard.js', '.every((c) => refused.has(c.cc))', '.every(() => true)'],
  ['the direction of the finding is turned around', 'agent/finding.js', 'sort((a, b) => b.value - a.value)', 'sort((a, b) => a.value - b.value)'],
  ['overlapping ranges count as apart', 'agent/ledger.js', "a.range[0] > b.range[1] ? 'higher'", "a.value > b.value ? 'higher'"],
  ['the model sees the values', 'agent/ledger.js', 'const row = { id: ids[i],', 'const row = { id: ids[i], value: f.value,'],
  ['no minimum sample', 'agent/readings.js', 'named.push(cc) && country.strata[stay].n < floor)', 'named.push(cc) && false)'],
  ['the wrong length of stay', 'agent/readings.js', 'figure(data, c.strata[stay], stay, outcome, {', "figure(data, c.strata.long, stay, outcome, {"],
  ['the address drops the outcome', 'agent/readings.js', "outcome === 'stay' ? '' : outcome]", "'']"],
  ['too few people, and no view of it', 'agent/conversation.js', 'main || turns.find((t) => thinOf(t.reading).length)', 'main'],
  ['the download leaves out the sample size', 'agent/download.js', 'n, ...(ci', "'', ...(ci"],
  ['the relay takes no worst case first', 'relay/budget.js', "await this.storage.put('spent', spent + worstCase);", ''],
  ['the relay lets calls overlap', 'relay/budget.js', 'const result = this.queue.then(change);', 'const result = change();'],
  ['the relay takes too little', 'relay/relay.js', 'nano(bytes + OVERHEAD, PRICE.input)', 'nano(bytes / 4, PRICE.input)'],
  ['the relay answers any site', 'relay/relay.js', '!origins.includes(origin)', 'false'],
  ['no caution between starting countries', 'agent/conversation.js', '.size > 1 ? wording[lang].caution : null', '.size > 99 ? wording[lang].caution : null'],
];

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-break-'));
let missed = 0;
try {
  for (const name of ['agent', 'data', 'relay', 'runtime', 'tests', 'atlas-shared.js', 'agent-manifest.json', 'scholar_outflow_lab.hocon', 'scholar_outflow_lab.network.json']) fs.cpSync(path.join(ROOT, name), path.join(dir, name), { recursive: true });
  const run = (file = '') => spawnSync(process.execPath, ['--test', ...(file.startsWith('relay') ? ['relay/relay.test.mjs'] : ['tests/agent/answers.test.mjs', 'tests/agent/guard.test.mjs', 'tests/agent/view.test.mjs'])], { cwd: dir, encoding: 'utf8' });
  if (run().status !== 0 || run('relay').status !== 0) { console.log('The tests fail before anything is broken.'); missed++; }
  else for (const [label, file, from, to] of BREAKS) {
    const at = path.join(dir, file), text = fs.readFileSync(at, 'utf8');
    if (text.split(from).length !== 2) { console.log(`MISSING  ${label}: the text to break is not in ${file} exactly once`); missed++; continue; }
    fs.writeFileSync(at, text.replace(from, () => to));
    const result = run(file), red = (result.stdout.match(/^ℹ fail (\d+)/m) || [])[1];
    fs.writeFileSync(at, text);
    if (result.status === 0) missed++;
    console.log(`${result.status === 0 ? 'NOT CAUGHT' : 'caught    '} ${label}${red ? ` (${red} tests red)` : ''}`);
  }
} finally { fs.rmSync(dir, { recursive: true, force: true }); }
console.log(missed ? `${missed} not caught` : `all ${BREAKS.length} breaks caught`);
process.exit(missed ? 1 : 0);
