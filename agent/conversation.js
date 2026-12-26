// One conversation: what was read, and what an answer becomes before it is shown. No page and no model in here, so the
// tests run it as it is.
import { Ledger, describe, orderLine } from './ledger.js';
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
    const turn = ledger.turn, read = turn.flatMap((t) => t.ids);
    const refusals = turn.flatMap((t) => t.reading.refusals);
    // A starting country the atlas does not cover is said also when the model asked for no reading of it.
    const list = await this.origins(), covered = list.map((o) => ({ cc: o.cc, name: o.name }));
    for (const cc of namedOrigins(question)) if (!list.some((o) => o.cc === cc) && !refusals.some((r) => r.reason === 'origin_not_covered' && r.asked.cc === cc)) refusals.push({ reason: 'origin_not_covered', asked: { cc }, covered });
    for (const topic of new Set([...topicsOf(question), ...checked.topics])) refusals.push({ reason: topic });
    // Figures the reader would otherwise lose: those of a sentence left out, or all of the turn when no text is left.
    const besides = checked.blocks.length || partners.length ? checked.lost : read.slice(0, 10);
    const shown = [...checked.cited, ...besides].map((id) => ledger.entries.get(id));
    const from = new Set(shown.filter((e) => e.type === 'rate').map((e) => e.origin.cc));
    const firstShown = [...checked.cited, ...besides][0], moved = turn.find((t) => t.ids.includes(firstShown) || t.countIds.includes(firstShown)) || turn.findLast((t) => t.reading.link);
    return {
      lang, blocks: checked.blocks.map((b) => ({ ...b, parts: b.parts.map((p) => p.id ? { figure: figure(p.id) } : p) })),
      besides: besides.map(figure), order: orderLine(lang, shown), caution: from.size > 1 ? wording[lang].caution : null,
      refusals: [...new Set(refusals.map((r) => refusalText(lang, r)))],
      notes: [checked.withheld && say.withheld, !shown.length && !refusals.length && !partners.length && !/^Stage 1 check/.test(checked.kept) && say.noReading].filter(Boolean),
      partners, link: moved?.reading.link || null, kept: checked.kept,
    };
  }
}

// The answer as plain text: for the tests, and for a reader who copies it.
export function asText(answer) {
  const say = SAY[answer.lang], fig = (f) => `${f.value} (${f.label})`;
  return [
    ...answer.blocks.map((b) => (b.kind === 'li' ? '- ' : '') + b.parts.map((p) => p.text ?? fig(p.figure)).join('')),
    ...(answer.besides.length ? [say.figuresRead, ...answer.besides.map((f) => '- ' + fig(f))] : []),
    ...[answer.order, answer.caution].filter(Boolean), ...answer.refusals.map((r) => `${say.notInData} ${r}`), ...answer.notes,
    ...answer.partners.map((p) => p.text ? `${say.partnerSays(p.name)}\n${p.text}\n${p.url}` : say.partnerEmpty(p.name)),
  ].join('\n');
}
