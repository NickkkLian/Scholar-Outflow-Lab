// One conversation: what was read, and what an answer is. No page and no model in here, so the tests run it as it is.
//
// The model chooses, the site speaks. Of the text a model returns only the ids are used that the ledger handed out in
// this conversation (ledger.js, named), so every sentence of an answer is written by code: finding.js and say.js.
import '../atlas-shared.js';
import { finding, title } from './finding.js';
import { Ledger } from './ledger.js';
import { countriesIn, routeIn } from './places.js';
import { createReadings, showOf, thinOf } from './readings.js';
import { REPLIES, SAY, lineOf, passageIn, quoteOf, refusalText, stepLabel } from './say.js';
import { EXAMPLES, startsOf, stepsFor } from './steps.js';

const { stayIn, wording } = globalThis.AtlasShared;
const STEPS = 3;   // buttons under an answer
// The one exception: the organiser's conformance check looks for its own marker in the answer. The whole text has to be
// exactly this.
const MARKER = /^Stage 1 check finished\. Stage1-[a-z0-9]{6}-done$/;

const langOf = (question) => /\p{Script=Han}/u.test(question) ? 'zh' : 'en';
const rated = (turn) => turn.reading.figures.length > 0, thin = (turn) => thinOf(turn.reading).length > 0;

export class Conversation {
  // load(cc) gives a data file, origins() the list of starting countries.
  constructor({ load, origins }) {
    this.origins = origins;
    this.readings = createReadings({ load, origins });
    this.ledger = new Ledger();
    this.earlier = [];      // the readings with figures of the turns before
  }

  // What a website_* tool returns to the model: ids and what they are about, no values.
  async read(action, args) {
    // Into one place from one starting country is a route, whichever way it was asked for.
    if (action === 'compare_origins' && args.origins?.length === 1) [action, args] = ['compare_destinations', { ...args, origin: args.origins[0], destinations: [args.destination] }];
    const turn = await this.#take({ action, reading: await this.readings[action](args) });
    this.ledger.turn.push(turn);
    this.onRead?.(turn);
    return turn.seen;
  }
  async #take(turn) { return this.ledger.take(turn, await stepsFor(this, turn)); }

  // A view of the atlas as an answer, without a model: a next step that was pressed, or a link.
  async open({ label = '', view, or }, lang) {
    let shown = await this.readings.shown(view.show, view);
    if (or && !(shown && rated(shown))) shown = await this.readings.shown(or.show, or);
    if (!shown) return null;
    const turn = await this.#take(shown), { ids, reading } = turn;
    // Of a university the shares that stayed and that returned; of anything else the first figures.
    const lines = ids.filter((_, i) => turn.action !== 'look_up_institution' || (!reading.figures[i].field && ['stay', 'ret'].includes(reading.figures[i].outcome))).slice(0, 3);
    return this.answer(label, [...lines, ...turn.stepIds.slice(0, STEPS)].join(' '), { lang, turns: [turn] });
  }

  async #placeIn(question) {
    const known = [];
    for (const cc of countriesIn(question)) if ((await this.readings.compare_origins({ destination: cc })).figures.length) known.push(cc);
    return known.length === 1 ? { of: known, stay: 'long' } : undefined;
  }

  // The model is told to read before it answers about places. Where it read nothing and answers with a figure of another
  // route, or with "a number from elsewhere" and no figure, the atlas reads the route that the question names. The ids then
  // are its reply and these figures; null where there is nothing to repair.
  async #repaired(question, ids) {
    const route = routeIn(question), rates = ids.map((id) => this.ledger.entries.get(id)).filter((e) => e?.type === 'rate'), replies = ids.filter((id) => id in REPLIES);
    if (!route || !(rates.length || replies.some((id) => id === 'r_elsewhere' || id === 'r_none')) || rates.some((f) => f.origin.cc === route.origin && route.places.includes(f.place.cc))) return null;
    await this.read('compare_destinations', { origin: route.origin, destinations: route.places });
    return [...replies, ...this.ledger.turn.at(-1).ids.slice(0, 3)];
  }

  // What the reader gets. text: what the model returned. partners: [{name, url, text}], the answers of other sites.
  // declined: the visitor did not want another site to be asked. turns: what was read for it.
  async answer(question, text, { partners = [], declined = false, lang = langOf(question), turns: read = this.ledger.turn } = {}) {
    const { ledger } = this, say = SAY[lang], named = ledger.named(text), ids = (!read.length && !partners.length && await this.#repaired(question, named)) || named, marker = MARKER.exec(String(text ?? '').trim())?.[0];
    // With nothing read now, a figure of an earlier answer counts only for the countries it is about.
    const asked = read.length ? [] : countriesIn(question), isAsked = ({ origin, place }) => !asked.length || asked.some((cc) => cc === origin.cc || cc === place.cc);
    const picked = (type) => ids.filter((id) => ledger.entries.get(id)?.type === type), rates = picked('rate').filter((id) => isAsked(ledger.entries.get(id))), turns = this.readings.together(read);
    // The view: the reading that holds every figure named, else that of the first one, else the first one with figures, else a route with too few people,
    // else, when nothing of the kind was read now, the earlier reading of that figure ("how many people is that?").
    const holds = (turn) => turn.ids.includes(rates[0]), main = turns.find((turn) => rates.length && rates.every((id) => turn.ids.includes(id))) || turns.find(holds) || turns.find(rated) || (turns.some(thin) ? undefined : this.earlier.findLast(holds)), seen = main || turns.find(thin);
    this.earlier.push(...turns.filter(rated));

    const refusals = turns.flatMap((t) => t.reading.refusals).filter((r) => r.reason !== 'no_field_sample').map((r) => inVisitorsWords(r, question));
    const uncovered = refusals.find((r) => r.reason === 'origin_not_covered'), passages = picked('passage');
    let reply = ids.find((id) => id in REPLIES);
    if ((reply === 'r_start' && uncovered) || (reply === 'r_none' && refusals.length) || (reply === 'r_about' && passages.length)) reply = undefined;   // said already, with the reason
    if (!ids.length || !(seen || refusals.length || passages.length || reply)) reply = 'r_about';
    const answered = partners.some((p) => p.text);
    if (answered && reply === 'r_about') reply = undefined;                 // what the other site said is the answer
    const said = REPLIES[reply]?.[lang], about = reply === 'r_about';

    const shown = rates.map((id) => ledger.entries.get(id)), first = main?.reading.figures[0];
    const origin = new Set([...shown, ...(main?.reading.figures || [])].map((f) => f.origin.cc)).size > 1, para = (words) => words && { text: words };
    const lines = shown.map((f, i) => ({ id: rates[i], entry: f, ...lineOf(lang, f, { origin: origin || !main || main.reading.view.kind === 'from', stay: f.stay.key !== first?.stay.key }), whole: quoteOf(lang, f) }));

    // The buttons: the 13 starting countries where one is missing; what else was read, and the next steps, those the model
    // chose or else the first ones; the examples where there is nothing to go on from.
    const button = (s) => ({ label: stepLabel(lang, s), view: s.view, or: s.or });
    // A place without a starting country: the one that was read, else the one that the question names.
    const place = main?.reading.view.kind === 'from' ? { of: [first.place.cc], stay: first.stay.key } : reply === 'r_start' && !read.length ? await this.#placeIn(question) : undefined;
    const starts = uncovered || reply === 'r_start' ? startsOf(uncovered?.covered || (await this.origins()).map((o) => ({ cc: o.cc, name: o.name })), uncovered?.want || place).map(button) : [];
    const chosen = picked('step').length ? picked('step') : (seen || turns.at(-1))?.stepIds || [];
    const steps = starts.length ? [] : [...turns.filter((t) => t !== seen && rated(t)).map((t) => ({ label: title(lang, t), view: viewOf(t) })), ...chosen.slice(0, STEPS).map((id) => button(ledger.entries.get(id)))];
    const { who, line } = main ? finding(lang, main) : {}, examples = { buttons: EXAMPLES.map(button) };

    return {
      lang, line, title: main ? title(lang, main) : refusals.length ? say.notInData : partners.length ? (partners[0].text ? say.answered : say.partnerEmpty)(partners[0].name) : passages.length ? say.about : said.title,
      // From top to bottom: a paragraph, the lines of the figures, or a row of buttons.
      body: [
        ...(about || starts.length ? [] : [para(said?.text)]), para(who), lines.length && { lines }, ...passages.map((id) => para(passageIn(lang, ledger.entries.get(id)))), ...[...new Set(refusals.map((r) => refusalText(lang, r)))].map(para), para(marker), ...partners.map((partner) => ({ partner })),
        starts.length && para(said?.text), starts.length && { buttons: starts }, steps.length && { buttons: steps }, ...(about ? [para(said.text), examples] : !starts.length && !steps.length && !answered ? [examples] : []),
      ].filter(Boolean),
      caution: origin ? wording[lang].caution : null, declined: declined && !partners.length ? say.declined : null, always: say.always,
      view: seen ? viewOf(seen) : null, rest: !seen && !answered, kept: [...ids, main && `(${title('en', main)}, ${stayIn('en', first.stay)})`].filter(Boolean).join(' ') || reply,
    };
  }
}

// What a view needs to be drawn again: from the address, or after the visitor moved the page's own controls.
const viewOf = ({ reading }) => {
  const { view } = reading, first = reading.figures[0] || thinOf(reading)[0];
  return { ...view, show: showOf(view), origin: view.kind === 'from' ? null : first.origin.cc, stay: first.stay.key };
};

// A reason names what was asked for. A name that is no country came from the model: it is repeated only as it stands in
// the visitor's question.
function inVisitorsWords(refusal, question) {
  const text = refusal.asked?.text?.trim(), at = text ? question.toLowerCase().indexOf(text.toLowerCase()) : -1;
  return refusal.asked?.text === undefined ? refusal : { ...refusal, asked: at < 0 ? {} : { text: question.slice(at, at + text.length) } };
}

// The answer as plain text, for the tests.
export function asText(answer) {
  const zh = answer.lang === 'zh';
  return [
    answer.title, answer.line, ...answer.body.flatMap(({ text, lines, buttons, partner }) => text || (partner && `${partner.name}: ${partner.text}`) || lines?.map((l) => `${l.name}${zh ? '：' : ': '}${l.value} ${l.said}${zh ? '' : ' '}${l.tail}`) || buttons.map((b) => `[${b.label}]`)),
    answer.caution, answer.declined, answer.always,
  ].filter(Boolean).join('\n');
}
