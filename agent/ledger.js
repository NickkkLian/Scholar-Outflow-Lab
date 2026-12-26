// The ledger of one conversation. A read hands everything it found to the ledger, and the model gets ids: f… for a
// figure, p… for a passage about the data, s… for a next step, each with what it is about and never with a value. The
// answer of a model is the ids in its text and nothing else of it (named); the page writes what they stand for.
import '../atlas-shared.js';
import { REPLIES, passageIn, placeName, stepLabel } from './say.js';
const { countryIn, stayIn, wording } = globalThis.AtlasShared;

// Whether two rates can be told apart: only when their published ranges do not touch.
export function comparison(a, b) {
  return a.range[0] > b.range[1] ? 'higher' : a.range[1] < b.range[0] ? 'lower' : 'overlap';
}

export class Ledger {
  constructor() { this.entries = new Map(); this.ids = new Map(); this.beginTurn(); }

  beginTurn() { this.turn = []; }

  // The same thing keeps its id through the conversation.
  add(prefix, entry) {
    const key = JSON.stringify(entry);
    if (!this.ids.has(key)) { const id = `${prefix}${[...this.entries.keys()].filter((k) => k.startsWith(prefix)).length + 1}`; this.ids.set(key, id); this.entries.set(id, entry); }
    return this.ids.get(key);
  }

  // The known ids in a text, in its order. Whatever else the text holds is dropped here and goes nowhere. A model that
  // thinks aloud ("r_none does not fit here") gives its answer on a line of ids alone: a reply counts only there then.
  named(text) {
    const ID = /(?<![A-Za-z0-9])(?:[fps]\d{1,4}|r_[a-z]+)(?![A-Za-z0-9])/g, lines = String(text ?? '').split('\n').map((line) => ({ ids: line.match(ID) || [], alone: !/[\p{L}\p{N}]/u.test(line.replace(ID, '')) }));
    const answered = lines.some((line) => line.ids.length && line.alone);
    return [...new Set(lines.flatMap(({ ids, alone }) => ids.filter((id) => alone || !answered || !id.startsWith('r_'))))].filter((id) => this.entries.has(id) || Object.hasOwn(REPLIES, id));
  }

  // Takes a reading in. seen: what the model may see of it.
  take({ action, reading }, steps) {
    const ids = reading.figures.map((f) => this.add('f', f)), passages = [...(reading.passages || [])];
    const passageIds = passages.map((p) => this.add('p', { type: 'passage', ...p })), stepIds = steps.map((s) => this.add('s', { type: 'step', ...s }));
    const seen = {
      figures: reading.figures.map((f, i) => ({
        id: ids[i], what: wording.en.legend[f.outcome], researchers_from: countryIn('en', f.origin.cc, f.origin.name), place: placeName('en', f.place),
        ...(f.place.institution ? { country: countryIn('en', f.place.cc, f.place.name) } : {}), ...(f.field ? { field: f.field } : {}), worked_there_for: stayIn('en', f.stay),
      })),
      passages: passages.map((p, i) => ({ id: passageIds[i], says: passageIn('en', { ...p, value: '…' }) })),
      next_steps: steps.map((s, i) => ({ id: stepIds[i], step: stepLabel('en', s) })),
      no_figure_because: reading.refusals.map((r) => r.reason.replace(/_/g, ' ')),
      answer_with: !ids.length && reading.refusals.length ? 'one line of s ids from this result and no other word. The page itself gives the reason why there is no figure.'
        : 'one line of ids and no other word. First r_none if the question is about a visa, a permit, a job, money or one person’s chances, or r_elsewhere if it brings a number of its own. Then ids from this result: at most three f ids, or the four outcomes of one university. The page has the values and writes every word.',
    };
    return { action, reading, ids, stepIds, seen };
  }
}
