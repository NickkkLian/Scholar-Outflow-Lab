// Proves that the tests of the assistant and of the relay can fail: one part taken out at a time, in a copy, and the
// tests have to turn red.   node tests/agent/break.mjs   Exit 0 only if every break is caught.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const BREAKS = [
  // the promise: ids, and nothing else of the model
  ['the text of the model is shown', 'agent/conversation.js', 'para(marker),', "para(marker || String(text ?? '')),"],
  ['the marker may be any code', 'agent/conversation.js', 'Stage1-[a-z0-9]{6}-done$/', 'Stage1-.*$/'],
  ['an id nobody gave out passes', 'agent/ledger.js', '.filter((id) => this.entries.has(id) || Object.hasOwn(REPLIES, id))', ''],
  ['a reply that is only talked about is given', 'agent/ledger.js', " || !answered || !id.startsWith('r_')", ' || true'],
  ['a name the model wrote comes back in a reason', 'agent/conversation.js', '.map((r) => inVisitorsWords(r, question))', ''],
  ['the model sees the values', 'agent/ledger.js', "id: ids[i], what:", "id: ids[i], value: f.value, what:"],
  ['the model sees the counts', 'agent/ledger.js', "{ ...p, value: '…' }", 'p'],
  // always there
  ['no line about visas and chances', 'agent/say.js', "always: 'Shares of sampled researchers. Nothing here is about visas or one person’s chances.'", "always: ''"],
  ['nothing read, and no reply', 'agent/conversation.js', "|| reply)) reply = 'r_about';", "|| reply)) reply ??= 'r_none';"],
  ['a view and no known id, and no reply', 'agent/conversation.js', 'if (!ids.length || !(seen', 'if (!(seen'],
  ['no caution between starting countries', 'agent/conversation.js', 'caution: origin ?', 'caution: false ?'],
  ['"nothing was sent" after something was sent', 'agent/conversation.js', 'declined && !partners.length ?', 'declined ?'],
  ['the page may reach a third site', 'agent/reach.js', 'this.hosts.has(this.#host(to))', 'true'],
  ['open positions are not offered to the other site', 'agent/reach.js', 'return other ?', 'return null && other ?'],
  ['every question is offered to the other site', 'agent/reach.js', 'OPENINGS.test(question) &&', ''],
  ['a read of this site is taken for the other site', 'agent/reach.js', "!f.name.startsWith('website_')", 'true'],
  // the sentences
  ['the direction of the finding is turned around', 'agent/finding.js', 'sort((a, b) => b.value - a.value)', 'sort((a, b) => a.value - b.value)'],
  ['overlapping ranges count as apart', 'agent/ledger.js', "a.range[0] > b.range[1] ? 'higher'", "a.value > b.value ? 'higher'"],
  ['the number of others that overlap', 'agent/finding.js', '`${close.length} others`', '`${rows.length} others`'],
  ['a university in the place of its country', 'agent/say.js', '`stayed in ${there}`', '`stayed at ${institution}`'],
  ['the low end of a range', 'agent/say.js', "percent(f.range[0]).replace('%', '')}", "percent(f.value).replace('%', '')}"],
  ['a line without its length of stay', 'agent/say.js', 'more.stay && stayIn(lang, f.stay)', 'false'],
  ['a line without its starting country', 'agent/conversation.js', " || main.reading.view.kind === 'from'", ''],
  ['another outcome is called "stayed"', 'agent/say.js', "ret: `returned to ${from}`, onward: 'moved", "ret: 'stayed', onward: 'moved"],
  ['a range is as wide as the share is large', 'agent/readings.js', 'p * (1 - p) / n', 'p / n'],
  ['"returned" is said with the words of "stayed"', 'agent/finding.js', '[did, at] = DID[lang][outcome]', '[did, at] = DID[lang].stay'],
  ['the atlas talks after the answer of another site', 'agent/conversation.js', 'const answered = partners.some((p) => p.text);', 'const answered = false;'],
  ['an earlier figure answers for another country', 'agent/conversation.js', '!asked.length || asked.some', 'true || asked.some'],
  ['two reads, and the view of the wrong one', 'agent/conversation.js', 'rates.every((id) => turn.ids.includes(id))', 'false'],
  ['the hour of a visitor is told as the end of the free questions', 'agent/reach.js', "? 'hour' : 'total'", "? 'total' : 'total'"],
  ['the place the question names is lost', 'agent/conversation.js', 'await this.#placeIn(question)', 'undefined'],
  // whose count, whose date
  ['a count without its starting country and length of stay', 'agent/say.js', "destinations: (v, p) => `For ${researchers('en', p)}, ${v}", 'destinations: (v, p) => `${v}'],
  ['a count with the length of stay of another one', 'agent/readings.js', "passage(data, stay, 'destinations'", "passage(data, 'long', 'destinations'"],
  ['a count of a list without its country', 'agent/readings.js', '...(cc ? { place: { cc, name: here[0].country } } : {}), ...(label', '...(label'],
  ['a date without whose file it is', 'agent/say.js', "The data file for researchers from ${names('en', [p.origin])} was made on", 'The data files were made on'],
  ['a place in the ranking with the length of stay asked for', 'agent/readings.js', 'data.meta.default_stratum, unit', 'stay, unit'],
  ['the minimum for a listed institution without its length of stay', 'agent/say.js', "人在那里工作 ${stayIn('zh', r.stay)}的机构才会列出。`,\n    institution_unclear", '人的机构才会列出。`,\n    institution_unclear'],
  ['the exact spelling of a name does not win', 'agent/places.js', '|| spelled.length) return spelled', ') return spelled'],
  // the reads and the view
  ['no minimum sample', 'agent/readings.js', 'named.push(cc) && country.strata[stay].n < floor)', 'named.push(cc) && false)'],
  ['the wrong length of stay', 'agent/readings.js', 'figure(data, c.strata[stay], stay, outcome, {', "figure(data, c.strata.long, stay, outcome, {"],
  ['the address drops the outcome', 'agent/readings.js', "outcome === 'stay' ? '' : outcome]", "'']"],
  ['too few people, and no view of it', 'agent/conversation.js', 'seen = main || turns.find(thin)', 'seen = main'],
  ['a route nobody read stays unread', 'agent/conversation.js', '&& await this.#repaired(question, named))', '&& null)'],
  ['a figure of another route counts', 'agent/conversation.js', 'f.origin.cc === route.origin && route.places', 'route.places'],
  ['two country names alone make a route', 'agent/places.js', "/(?:^| )from (?:the )?$/.test(words.slice(0, m.index))", 'true'],
  ['a follow-up loses the view', 'agent/conversation.js', 'this.earlier.findLast(holds)', 'undefined'],
  ['a next step without an answer', 'agent/steps.js', 'list.filter((_, i) => answered[i])', 'list'],
  ['a starting country without an answer', 'agent/conversation.js', 'if (or && ', 'if (false && '],
  ['the place asked about is lost', 'agent/conversation.js', 'uncovered?.want || place)', 'uncovered?.want)'],
  ['the comparison asked for is lost', 'agent/readings.js', '{ of: destinations.map(countryCode).filter(Boolean), stay }', 'undefined'],
  ['the download leaves out the sample size', 'agent/download.js', 'n, ...OUTCOMES', "'', ...OUTCOMES"],
  // other sites, and the relay
  ['"lower" goes to other sites as overlap', 'bridge/bridge-actions.js', "lower: 'lower, the ranges do not overlap'", "lower: 'the ranges overlap, the order is not settled'"],
  ['the relay takes no worst case first', 'relay/budget.js', "await this.storage.put('spent', spent + worstCase);", ''],
  ['the relay lets calls overlap', 'relay/budget.js', 'const result = this.queue.then(change);', 'const result = change();'],
  ['the relay takes too little', 'relay/relay.js', 'nano(bytes + OVERHEAD, PRICE.input)', 'nano(bytes / 4, PRICE.input)'],
  ['the relay believes a use of nothing', 'relay/relay.js', 'Number.isInteger(n) && n > 0)', 'Number.isInteger(n))'],
  ['the relay answers any site', 'relay/relay.js', '!origins.includes(origin)', 'false'],
];

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-break-'));
let missed = 0;
try {
  for (const name of ['agent', 'bridge', 'data', 'relay', 'scripts', 'runtime', 'tests', 'atlas-shared.js', 'agent-manifest.json', 'scholar_outflow_lab.hocon', 'scholar_outflow_lab.network.json']) fs.cpSync(path.join(ROOT, name), path.join(dir, name), { recursive: true });
  const run = (file = '') => spawnSync(process.execPath, ['--test', ...(file.startsWith('relay') ? ['relay/relay.test.mjs'] : ['answers', 'bridge', 'conversation', 'view', 'words'].map((name) => `tests/agent/${name}.test.mjs`))], { cwd: dir, encoding: 'utf8' });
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
