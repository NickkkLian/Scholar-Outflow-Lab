// One conversation: what was read, and what an answer becomes before it is shown. No page and no model in here, so the
// tests run it as it is.
import { Ledger, describe } from './ledger.js';
import { compare, finding, title } from './finding.js';
import { createReadings } from './readings.js';
import { guard, topicsOf } from './guard.js';
import { namedOrigins } from './places.js';
import { SAY, refusalText } from './say.js';
import '../atlas-shared.js';

const { countryIn, wording } = globalThis.AtlasShared;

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

  forget() { this.ledger = new Ledger(); }

  // What a website_* tool returns to the model: ids and names, no values.
  async read(action, args) { return this.ledger.take(action, await this.readings[action](args)); }

  // Turns the model's text into what the reader gets. partners: [{name, url, text}], the answers of other sites.
  async answer(question, text, partners = []) {
    const lang = /\p{Script=Han}/u.test(question) ? 'zh' : 'en', say = SAY[lang], { ledger } = this;
    const checked = guard(text, { ledger, question, atlas: await this.atlas });
    const figure = (id) => ({ id, ...describe(lang, ledger.entries.get(id)) });
    const turns = ledger.turn, refusals = turns.flatMap((t) => t.reading.refusals);
    // A starting country the atlas does not cover is said also when the model asked for no reading of it.
    const list = await this.origins(), covered = list.map((o) => ({ cc: o.cc, name: o.name }));
    for (const cc of namedOrigins(question)) if (!list.some((o) => o.cc === cc) && !refusals.some((r) => r.reason === 'origin_not_covered' && r.asked.cc === cc)) refusals.push({ reason: 'origin_not_covered', asked: { cc }, covered });
    for (const topic of new Set([...topicsOf(question), ...checked.topics])) refusals.push({ reason: topic });

    const filled = (parts) => parts.map((p) => p.id ? { figure: figure(p.id) } : p);
    const findings = turns.map((t) => finding(lang, t)).filter(Boolean).map((f) => ({ ...f, items: f.items.map((i) => i.id ? { name: i.name, figure: figure(i.id) } : i) }));
    // Several institutions looked up one by one: their stay rates are compared by code as well.
    const looked = turns.filter((t) => t.action === 'look_up_institution' && t.reading.figures.length).map((t) => t.reading.figures[0]);
    if (looked.length > 1 && new Set(looked.map((f) => f.origin.cc + f.stay.key)).size === 1) findings[0].line = compare(lang, looked);

    const shown = [...new Set([...turns.flatMap((t) => t.ids), ...checked.cited])].map((id) => ledger.entries.get(id));
    const main = turns.find((t) => t.reading.figures.length) || turns.findLast((t) => t.reading.link) || turns[0];
    return {
      lang, title: main ? title(lang, main) : refusals.length ? title(lang, { action: '', reading: { figures: [] } }) : null, findings, view: main?.reading.figures.length ? { action: main.action, figures: main.reading.figures, ids: main.ids } : null,
      blocks: checked.blocks.map((b) => ({ ...b, parts: filled(b.parts) })),
      caution: new Set(shown.filter((e) => e.type === 'rate').map((e) => e.origin.cc)).size > 1 ? wording[lang].caution : null,
      refusals: [...new Set(refusals.map((r) => refusalText(lang, r)))],
      notes: [checked.withheld && say.withheld, checked.claims && say.claims, !shown.length && !turns.length && !refusals.length && !partners.length && !/^Stage 1 check/.test(checked.kept) && say.noReading].filter(Boolean),
      partners, link: main?.reading.link || null, kept: checked.kept,
    };
  }
}

// The answer as plain text: for the tests, and for a reader who copies it.
export function asText(answer) {
  const say = SAY[answer.lang], words = (parts) => parts.map((p) => p.text ?? `${p.figure.value} (${p.figure.label})`).join('');
  return [
    answer.title, ...answer.findings.flatMap((f) => [f.line, f.who, ...f.items.map((i) => `- ${i.name}${i.figure ? `: ${i.figure.value} (${i.figure.label})` : ''}`), f.ordered]),
    ...answer.blocks.map((b) => (b.kind === 'li' ? '- ' : '') + words(b.parts)),
    answer.caution, ...answer.refusals.map((r) => say.notInData + (answer.lang === 'zh' ? '' : ' ') + r), ...answer.notes,
    ...answer.partners.map((p) => p.text ? `${say.partnerSays(p.name)}\n${p.text}\n${p.url}` : say.partnerEmpty(p.name)),
  ].filter(Boolean).join('\n');
}
