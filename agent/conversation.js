// One conversation: what was read, and what an answer becomes before it is shown. No page and no model in here, so the
// tests run it as it is.
import { Ledger, describe, placeName } from './ledger.js';
import { finding, title } from './finding.js';
import { createReadings, showOf, thinOf } from './readings.js';
import { guard, topicsOf } from './guard.js';
import { countriesIn, namedOrigins } from './places.js';
import { SAY, refusalText } from './say.js';
import '../atlas-shared.js';

const { countryIn, fieldIn, stayIn, wording } = globalThis.AtlasShared;

export const langOf = (question) => /\p{Script=Han}/u.test(question) ? 'zh' : 'en';

export class Conversation {
  // load(cc) gives a data file, origins() the list of starting countries.
  constructor({ load, origins }) {
    this.origins = origins;
    this.readings = createReadings({ load, origins });
    this.atlas = (async () => {
      const list = await origins(), { meta } = await load(list[0].cc);
      const bounds = Object.values(meta.strata).flatMap((s) => [s.min, s.max]).filter((n) => n < 99);
      return { origins: list.length, years: [...bounds, meta.followup_years] };
    })();
    this.atlas.catch(() => {});   // reported by the turn that needs it
    this.forget();
  }

  forget() { this.ledger = new Ledger(); this.before = null; }

  // What a website_* tool returns to the model: ids and names, no values.
  async read(action, args) {
    const seen = this.ledger.take(action, await this.readings[action](args));
    this.onRead?.(this.ledger.turn.at(-1));
    return seen;
  }

  // Turns the model's text into what the reader gets. partners: [{name, url, text}], the answers of other sites.
  // declined: the visitor did not want another site to be asked.
  async answer(question, text, partners = [], declined = false) {
    const lang = langOf(question), say = SAY[lang], { ledger } = this;
    const checked = guard(text, { ledger, question, atlas: await this.atlas }), turns = this.readings.together(ledger.turn);
    const refusals = turns.flatMap((t) => t.reading.refusals).filter((r) => r.reason !== 'no_field_sample');   // for the model only
    // A starting country the atlas does not cover is said also when the model asked for no reading of it.
    const list = await this.origins(), covered = list.map((o) => ({ cc: o.cc, name: o.name }));
    // "Back from the UK" names a destination that was read, not a start.
    const read = new Set(ledger.turn.flatMap(({ reading: r }) => [...r.figures.map((f) => f.place.cc), ...r.refusals.map((x) => x.place?.cc), ...(r.figures.length || r.view?.kind !== 'dest' ? [] : r.view.of), r.view?.to, r.view?.cc]));
    for (const cc of namedOrigins(question)) if (!read.has(cc) && !list.some((o) => o.cc === cc) && !refusals.some((r) => r.reason === 'origin_not_covered' && r.asked.cc === cc)) refusals.push({ reason: 'origin_not_covered', asked: { cc }, covered });
    for (const topic of new Set([...topicsOf(question), ...checked.topics])) refusals.push({ reason: topic });

    // The view the map moves to: the first reading with figures, else the first route with too few people for a rate.
    // Without either the title says what the answer is about. An answer that reads nothing new and names a figure of
    // the answer before ("how many people is that?") keeps that answer's view.
    const again = !turns.length && this.before?.ids.some((id) => checked.cited.includes(id)) ? this.before : undefined;
    const main = turns.find((t) => t.reading.figures.length) || again, seen = main || turns.find((t) => thinOf(t.reading).length), about = turns.find((t) => t.reading.caveats);
    const figure = (id, near) => { const entry = ledger.entries.get(id); return { id, entry, ...describe(lang, entry), unsaid: near === undefined ? [] : unsaid(lang, entry, main, near) }; };
    const findings = [main, ...turns.filter((t) => t !== main)].filter(Boolean).map((t) => ({ turn: t, ...finding(lang, t) })).filter((f) => f.items)
      .map(({ turn: t, ...f }) => ({ ...f, title: title(lang, t), view: viewOf(t), items: f.items.map((i) => i.id ? { name: i.name, figure: figure(i.id) } : i) }));

    if (main) this.before = main;
    const shown = [...new Set([...turns.flatMap((t) => t.ids), ...checked.cited])].map((id) => ledger.entries.get(id));
    const plain = !shown.length && !turns.length && !refusals.length && !partners.length;
    return {
      lang, title: main || about ? title(lang, main || about) : refusals.length || declined ? title(lang, { action: '', reading: { figures: [] } }) : partners.length ? (partners[0].text ? say.answered : say.partnerEmpty)(partners[0].name) : say.noFigure,
      findings, view: seen ? viewOf(seen) : null,
      blocks: checked.blocks.map((b) => ({ ...b, parts: b.parts.map((p) => p.id ? { figure: figure(p.id, b.parts.map((q) => q.text || '').join(' ')) } : p) })),
      caution: new Set(shown.filter((e) => e.type === 'rate').map((e) => e.origin.cc)).size > 1 ? wording[lang].caution : null,
      refusals: [...new Set(refusals.map((r) => refusalText(lang, r)))], covered: refusals.some((r) => r.reason === 'origin_not_covered') ? covered : [],
      notes: [checked.withheld && say.withheld(checked.withheld), checked.claims && say.claims(checked.claims), checked.advice && say.advice(checked.advice), declined && say.declined, plain && !declined && !/^Stage 1 check/.test(checked.kept) && say.noReading].filter(Boolean),
      partners, link: (main || turns.findLast((t) => t.reading.link))?.reading.link || null, kept: checked.kept,
    };
  }
}

// What a view needs to be drawn again: from the address, or after the visitor moved the page's own controls.
const viewOf = ({ reading }) => {
  const { view } = reading, first = reading.figures[0] || thinOf(reading)[0];
  return view && first ? { ...view, show: showOf(view), origin: view.kind === 'from' ? null : first.origin.cc, stay: first.stay.key } : null;
};

// What a figure stands for and neither the answer's first line nor its own sentence says: it is written beside the value.
function unsaid(lang, entry, main, near) {
  if (entry.type !== 'rate') return [];
  const f = main?.reading.figures[0], same = (key) => f && main.reading.figures.every((x) => key(x) === key(entry)), named = countriesIn(near).map((c) => c.cc);
  const place = entry.place.institution ? near.toLowerCase().includes(entry.place.institution.toLowerCase()) : named.includes(entry.place.cc);
  return [
    entry.outcome !== 'stay' && wording[lang].out[entry.outcome],
    !same((x) => x.origin.cc) && !named.includes(entry.origin.cc) && countryIn(lang, entry.origin.cc, entry.origin.name),
    !same((x) => x.place.institution || x.place.cc) && !place && placeName(lang, entry.place),
    entry.field && !same((x) => x.field) && fieldIn(lang, entry.field), !same((x) => x.stay.key) && stayIn(lang, entry.stay),
  ].filter(Boolean);
}

// The answer as plain text: for the tests, and for a reader who copies it.
export function asText(answer) {
  const say = SAY[answer.lang], words = (parts) => parts.map((p) => p.held ? ` [${say.removed}]` : p.text ?? `${p.figure.value} (${p.figure.label})`).join('');
  return [
    answer.title, ...answer.findings.flatMap((f) => [f.line, f.who, ...f.items.map((i) => `- ${i.name}${i.figure ? `: ${i.figure.value} (${i.figure.label})` : ''}`)]),
    ...answer.blocks.map((b) => (b.kind === 'li' ? '- ' : '') + words(b.parts)),
    answer.caution, ...answer.refusals.map((r) => say.notInData + (answer.lang === 'zh' ? '' : ' ') + r + (/[:：]$/.test(r) ? ` ${answer.covered.map((o) => countryIn(answer.lang, o.cc, o.name)).join(', ')}` : '')), ...answer.notes,
    ...answer.partners.map((p) => p.text ? `${say.partnerSays(p.name)}\n${p.text}\n${p.url}` : say.partnerEmpty(p.name)),
  ].filter(Boolean).join('\n');
}
