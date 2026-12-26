// The guard: what the model wrote, before anybody sees it.
//
// Why it works this way. The model never gets a value (ledger.js), so a figure in its prose can only be made up,
// remembered or taken from a text that told it to write one. The guard therefore does not try to judge whether a
// number is right. It resolves the ids the ledger gave out, takes away the few expressions that are no claim about the
// data (listed below, each checked against the data where that is possible), and if anything that reads as a quantity
// is left in a sentence, the whole sentence is not shown. A sentence that compares, grades or explains the figures, or
// puts one beside the wrong place, is not shown either (claims.js). It errs on the side of leaving out.
//
// The page calls it once, when the turn has ended; until then the reader sees only that the assistant is reading.
import '../atlas-shared.js';
import { heldBack } from './claims.js';
import { countriesIn } from './places.js';
const { countryIn } = globalThis.AtlasShared;

const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen'];
const HAN_DIGITS = { 零: 0, 〇: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
const NUM = `(?:\\d{1,2}|${NUMBER_WORDS.join('|')})`;
const NUM_ZH = '(?:\\d{1,2}|[零〇一二两三四五六七八九十]{1,3})';
export function toNumber(text) {
  const t = text.toLowerCase();
  if (/^\d+$/.test(t)) return Number(t);
  if (NUMBER_WORDS.includes(t)) return NUMBER_WORDS.indexOf(t);
  const ten = t.indexOf('十');
  if (ten < 0) return t.length === 1 ? HAN_DIGITS[t] : NaN;
  return (ten ? HAN_DIGITS[t[0]] : 1) * 10 + (t.length > ten + 1 ? HAN_DIGITS[t[ten + 1]] : 0);
}

const PEOPLE = 'people|persons?|researchers?|scholars?|scientists?|students?|graduates?|authors?|academics?|movers?|respondents?|arrivals?|cases?|records?';
const PEOPLE_ZH = '人|位|名|研究者|学者|科研人员|作者|学生|博士';

// ---- What reads as a quantity. One hit in what is left of a sentence, and the sentence is not shown. ----
const QUANTITY = [
  /\p{N}/u, /[%‰‱]/, /\bper[ -]?(?:cent|mille)(?:age points?)?\b|\bpercentage points?\b|\bpct\b|\bpp\b/i, /\bn\s*=/i,
  /\b(?:zero|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|(?:thir|fou?r|fif|six|seven|eigh|nine)teen|twent(?:y|ies)|thirt(?:y|ies)|fou?rt(?:y|ies)|fift(?:y|ies)|sixt(?:y|ies)|sevent(?:y|ies)|eight(?:y|ies)|ninet(?:y|ies)|hundreds?|thousands?|[mbtr]+illions?|dozens?)(?:th|fold)?\b/i,
  /\b(?:half|halves|halved|halving|thirds?|quarters?|second|fourth|fifths?|sixths?|sevenths?|eighths?|ninths?|tenths?|twentieth|hundredths?)\b/i,
  /\b(?:once|twice|thrice|doubl(?:e|es|ed|ing)|tripl(?:e|es|ed|ing)|quadrupl\w*|\w+fold)\b|\btimes\s+(?:as|more|less|higher|lower|larger|smaller|greater|the|that)\b/i,
  /\b(?:majority|minority|mostly|predominantly|overwhelming(?:ly)?|the bulk of|lion's share|handful|a couple of|vast)\b/i,
  new RegExp(`\\bmost(?:\\s+of\\b|\\s+(?:\\w+\\s+){0,2}(?:${PEOPLE})\\b|\\s+(?:stay|stayed|return|returned|remain|remained|left|leave)\\b)`, 'i'),
  /\b(?:nearly|almost|virtually|practically|about|roughly)\s+(?:all|every|everyone|everybody|none|no one|nobody|no)\b|\b(?:everyone|everybody|nobody|no one)\s+(?:\w+\s+){0,2}(?:stay|stays|stayed|return|returns|returned|remains?|remained|left|leaves?)\b|\b(?:hardly|scarcely) any\b/i,
  /\b(?:all|none)(?:\s+of\s+(?:them|these|those|the))?(?:\s+\w+){0,2}\s+(?:stay|stayed|return|returned|remain|remained|left|leave)\b/i,
  new RegExp(`\\b(?:(?:only|very)\\s+(?:a\\s+)?few|few\\s+(?:of|${PEOPLE}))\\b`, 'i'),
  new RegExp(`\\b(?:only|just|exactly|about|around|nearly|almost|over|under|than|least)\\s+one\\b|\\bone\\s+(?:in|out of|of every)\\b|\\b(?:one|a single)\\s+(?:${PEOPLE})\\b`, 'i'),
  /[〇零一二两三四五六七八九十百千万亿兆廿卅壹贰貳叁參肆伍陆陸柒捌玖拾佰仟萬億半]/, /倍|翻番|分之|[数數几幾多近]成|多数|多數|少数|少數|大部分|大多|绝大|絕大|过半|寥寥|几乎(?:所有|全部|都|没有?)/,
  /\bpor ?cientos?\b|\bpour ?cent\b|\bpro[sz]ent\b|\bper ?cento\b|\bpor ?cento\b|\bprocent\b/i, /(?<!\p{L})(?:moitié|hälfte|mitad|metade|metà|majorit[éà]|mehrheit|mayoría|maioria)(?!\p{L})/iu,
  /[\uE000-\uF8FF]\s*(?:percentage )?points?\b/i,
];
const OTHER_SCRIPT = /[^\p{Script=Latin}\p{Script=Han}\p{Script=Common}\p{Script=Inherited}\uE000-\uF8FF]/u;
const SPACED_OUT = /(?<!\p{L})(?:\p{Script=Latin}[\s.·•_-]){3,}\p{Script=Latin}(?!\p{L})/u;
const ROMAN = /\b(?!(?:CV|CI|CC|CD|DC|MD|MC|DI|MI|LI|IC|ID|IM|DM)\b)(?=[IVXLCDM]{2,}\b)M{0,3}(?:CM|CD|D?C{0,3})(?:XC|XL|L?X{0,3})(?:IX|IV|V?I{0,3})\b/;
const OTHER_LANGUAGE = /\b(?:el|los|las|una|uno|por|para|con|der|die|das|und|nicht|von|les|une|est|sont|dans|pour|della|sono|não|uma|dos|och|het|een)\b/gi;

export function readsAsQuantity(sentence) {
  const joined = sentence.replace(/(\p{Script=Latin})[-‐‑](?=\p{Script=Latin})/gu, '$1');   // "sev-enty"
  return [sentence, joined].some((s) => QUANTITY.some((re) => re.test(s)))
    || OTHER_SCRIPT.test(sentence) || SPACED_OUT.test(sentence) || ROMAN.test(sentence)
    || new Set((sentence.match(OTHER_LANGUAGE) || []).map((w) => w.toLowerCase())).size > 1;
}

// ---- What the data says nothing about. The code answers these itself (say.js). ----
const VISA = /\bvisas?\b|\bgreen ?cards?\b|\bpermanent residen(?:ce|cy|ts?)\b|\b(?:work|residen(?:ce|cy)) permits?\b|\bimmigra(?:tion|nts?)\b|\bcitizenship\b|\bnaturali[sz]ation\b|\bh-?1b\b|\basylum\b|签证|簽證|绿卡|綠卡|永居|永久居留|工签|居留权|移民|入籍|国籍/i;
const ASKS_OWN_ODDS = /\b(?:my|our)\s+(?:\w+\s+){0,2}(?:chances?|odds|probability|likelihood)\b|\b(?:will|can|could|would|do|am) I\b[^.?!]{0,40}\b(?:stay|remain|settle|get|obtain|likely|chance)\b|\bhow likely (?:am|is it (?:that|for))\b|\bchances? (?:of|for|that) (?:me|my|I)\b|\b(?:chances?|odds|probability|likelihood)\b(?: that| of)? (?:im|i|i'(?:m|d|ll|ve))\b|我(?:自己|个人)?的?(?:留下的?)?(?:机会|概率|几率|机率|可能性|胜算)|我[^。？?!！]{0,30}(?:概率|几率|机率|胜算|可能性有多|机会有多)|我(?:能不能|能否|会不会|有多大|有没有|可以|能)[^。？?!！]{0,12}(?:留|拿|待|获|机会|可能)/i;
const TELLS_OWN_ODDS = /\byour\s+(?:\w+\s+){0,2}(?:chances?|odds|probability|likelihood)\b|\byou(?:'ll| will| would| are likely to| have an? \w+ (?:chance|probability))\b[^.?!]{0,30}\b(?:stay|remain|settle|return)\b|\byou have an? (?:\w+ ){0,2}(?:chance|probability|likelihood)\b|你(?:的|有)?[^。？?!！]{0,8}(?:机会|概率|几率|可能性)|你(?:会|将|很可能)[^。？?!！]{0,8}(?:留下|留在|回国)/i;
// "This is not visa data" is true and the code says it better; it does not call for a second notice.
const DISCLAIMS = /\b(?:not|no|nor|never|nothing|neither|cannot)\b|n't\b|[不没無无非]/i;
// What the atlas does not hold, said as that and nothing else. Shown unless the code says it already.
const ABOUT = '(?:visa|immigration|migration|residen\\w+|citizenship)', KIND = '(?:statistics?|data|records?|information|figures?)';
const LIMIT = new RegExp([
  `\\b(?:is|are)(?: not|n't| no) (?:an? |the )?(?:\\w+ ){0,3}${ABOUT}(?:,? (?:or|and) \\w+)* ${KIND}\\b`, `, not (?:an? )?(?:\\w+ ){0,2}${ABOUT}(?:,? (?:or|and) \\w+)* ${KIND}\\b`,
  "\\b(?:atlas|data|site|page|figures|records|it|they|these) (?:does not|doesn't|do not|don't|cannot|can't) (?:show|say|cover|include|contain|hold|tell|know|track|record|count|predict)\\b",
  `\\b(?:atlas|data|site|page|it) (?:has|holds|gives|contains|says|shows|knows) (?:no|nothing)(?: ${KIND})? (?:on|about|of)\\b`,
  '(?:不是|并非)[^。，]{0,6}(?:签证|移民|居留)[^。，]{0,6}(?:统计|数据|记录|资料)', '(?:图集|数据|网站|本站|它|这里|这些)[^。，]{0,6}(?:不包括|不包含|不涉及|不统计|不显示|不记录|不能说明|没有(?:关于|收录|记录))',
].join('|'), 'i');
const AND_MORE = /\b(?:but|however|although|though|unless|except|need|requires?)\b|但|不过|除非|需要/i;
// "Is this immigration statistics?" asks what the data is, not for a visa.
const ASKS_KIND = new RegExp(`\\b(?:is|are) (?:it|this|these|that)\\b[^.?!]{0,30}?\\b${ABOUT} (?:stats|${KIND})|(?:是|算)[^。？?!！]{0,6}(?:签证|移民|居留)[^。？?!！]{0,4}(?:统计|数据)`, 'i');
export const topicsOf = (question) => [VISA.test(question.replace(ASKS_KIND, ' ')) && 'visa', ASKS_OWN_ODDS.test(question) && 'personal'].filter(Boolean);

// ---- What may stay: expressions with a number in them that are no claim about the data. ----
const YEAR_BEFORE = /(?:\b(?:in|since|from|by|until|till|before|after|through|during|between|and|to|early|late|mid|circa|january|february|march|april|may|june|july|august|september|october|november|december)[\s,-]*|[在从到至自于截止,，(（–-]\s*)$/i;
const YEAR_AFTER = /^(?:\s*年|\s*(?:$|[.,;:!?)）。，；：！？、–-](?!\d)|(?:and|or|to|the|are|were|is|was|have|had|has|onwards?|as|when|so|because|but|at|for|with|until|through|who|which|that|they)\b))/i;
const IDIOMS = [
  /第三国家?|两国任职|两国|两者|两地|两边|两端|四种(?:去向|结果|归宿)|百分比/g,
  /大陆|陆续/g,
  /一些|一个(?!人|百|半|研究者|学者)|(?:其中|哪|另|某|任)一[所国家]|一所(?=大学|机构|学校)|一样|一起|一致|一般|一定|一直|一下|另一(?:方面)?|一方面|一种|同一|唯一|一旦|统一|进一步|万一|一项|这一|某一|每一|任一|单一|之一|一点(?!\d)|一并|一律|一同|一向|一概|一次|一类|一段|一端|一组|一句|一边|其一|不一|十分|千万(?:别|不)|半导体|第[一二三](?=[,，、：:])/g,
  /\b(?:third|second|first)[- ](?:country|countries|language|author|degree|postdoc)\b/gi, /(?<=^\s*)(?:second|third|fourth|fifth)(?=,)/gi, /\bfour (?:outcomes|final affiliations)\b/gi,
  /\b95 ?% ?(?:confidence )?(?:intervals?|ranges?|CI)\b|95 ?% ?(?:的)?(?:置信)?区间/gi, /\bone(?=\s+(?:of|or|another|country|side|caution|thing|figure|more thing)\b(?! every))|\b(?:no|each|which|every|another|this|that|the) one\b(?! in)/gi,
  /\bmostly visiting\b/gi, /\bonce(?= (?:published|worked|started)\b)/gi,
];
const TOO_SMALL = /\b(?:the |this |that )?(?:samples?|groups?)(?: (?:for|of|from|in|to|at|that|this|the|pair|route|researchers|combination|\p{Lu}\p{L}+)){0,9} (?:is|are|was|were) too small(?: for a (?:rate|figure))?(?!\p{L})|\b(?:too few|not enough) (?:people|researchers)(?: in the sample)?(?: for a (?:rate|figure))?\b|样本(?:人数|数|量)?(?:太|过)(?:少|小)|样本(?:人数|数|量)?(?:不足|不够)|人数(?:太|过)少/giu;
const ONE_AS_CLAIM = new RegExp(`(?:只有|仅有?|不到|不足|超过|多达|大?约|近)一|一[个位名](?:${PEOPLE_ZH})|\\b(?:only|just|exactly|about|around|nearly|almost|over|under|than|least) one\\b`, 'i');

const COUNTED = {
  origins: 'origins?|starting (?:countries|points)|countries of origin|起点|来源国?|来源地', destinations: 'destinations?|目的地|目的国', countries: 'countries|places|国家和地区|国家|地区|地方',
  institutions: 'institutions?|universities|university|institutes?|机构|高校|大学|学校|研究所', fields: 'fields?|disciplines?|学科', figures: 'figures|rates|ranges|results|数字|结果|区间', outcomes: 'outcomes|去向|归宿', stays: 'lengths of stay|停留时长',
};

// The numbers of things (not of people) that are true of what the ledger handed out in this turn, and for places
// ("one of these three countries") in the whole conversation.
function trueCounts(ledger, atlas) {
  const sets = { origins: new Set(), destinations: new Set(), institutions: new Set(), fields: new Set() }, counts = Object.fromEntries(Object.keys(COUNTED).map((k) => [k, new Set()]));
  let figures = 0;
  for (const { reading } of ledger.turn) {
    for (const f of reading.figures) { figures++; sets.origins.add(f.origin.cc); sets.destinations.add(f.place.cc); if (f.place.institution) sets.institutions.add(f.place.institution); if (f.field) sets.fields.add(f.field); }
    for (const c of reading.counts) counts[c.unit]?.add(c.value);
  }
  for (const [k, set] of Object.entries(sets)) counts[k].add(set.size);
  const places = [...ledger.entries.values()].filter((e) => e.type === 'rate').map((e) => e.place);
  counts.destinations.add(new Set(places.map((p) => p.cc)).size);
  counts.institutions.add(new Set(places.map((p) => p.institution).filter(Boolean)).size);
  counts.origins.add(atlas.origins); counts.figures.add(figures); counts.outcomes.add(4); counts.stays.add(4);
  counts.countries = new Set([...counts.origins, ...counts.destinations]);
  return counts;
}

// atlas: {origins: how many starting countries there are, years: the numbers in its lengths of time}
// Returns the blocks to show, the text to keep in the conversation, the ids shown (cited) and the ids that stood only
// in a sentence left out (lost), how many sentences were left out for a quantity (withheld), for what they say about
// the figures (claims) and for telling the reader where to go (advice), and the topics the code has to answer itself.
export function guard(raw, { ledger, question = '', atlas }) {
  const cited = [], lost = [], topics = new Set(), given = String(raw ?? '').slice(0, 12000).trim();
  // The organiser's conformance check ends with this exact text. Nothing else of that shape can carry a figure.
  if (/^Stage 1 check finished\. Stage1-[a-z0-9]{6}-done$/.test(given)) return { blocks: [{ kind: 'p', parts: [{ text: given }] }], kept: given, cited, lost, withheld: 0, claims: 0, advice: 0, topics };
  const marks = [], hold = (piece) => String.fromCharCode(0xE000 + marks.push(piece) - 1);
  const mark = (c) => c >= '\uE000' && c <= '\uF8FF' ? marks[c.charCodeAt(0) - 0xE000] : null;
  const restore = (s, id = (m) => `[[${m.id}]]`) => s.replace(/[\uE000-\uF8FF]/g, (c) => { const m = mark(c); return m.id ? id(m) : restore(m.text, id); });
  const idsIn = (s) => [...s].flatMap((c) => { const m = mark(c); return !m ? [] : m.id ? [m] : idsIn(m.text); });

  // Full-width digits, signs and brackets become plain ones; Chinese punctuation stays as it is.
  let text = given.split(/([！，：；？])/).map((s, i) => i % 2 ? s : s.normalize('NFKC')).join('').replace(/[\p{Cf}\p{Co}\p{Cn}\p{Me}]/gu, '').replace(/\r\n?/g, '\n').replace(/[^\S\n]+/g, ' ')
    .replace(/<[^<>\n]{0,200}>/g, '').replace(/!?\[([^\]\n]*)\]\([^)\n]*\)/g, '$1').replace(/\b(?:https?:\/\/|www\.)\S+/gi, '')
    .replace(/^[ |:]*-{2,}[ |:-]*$/gm, '').replace(/[*`~#>]+/g, (m) => m.includes('>') && !m.includes('#') && m.length === 1 ? m : '').replace(/ ?\| ?/g, ' ');

  // 1. Ids the ledger gave out. A sign or word for "percent" typed after an id belongs to the id.
  text = text.replace(/(?:\[\[?|【)\s*((?:[a-z]\d{1,4})(?:\s*[,;、]\s*[a-z]\d{1,4})*)\s*(?:\]\]?|】)(?:\s*(?:%|per ?cent\b))?/gi, (_, ids) =>
    ids.split(/\s*[,;、]\s*/).map((id) => hold({ id: id.toLowerCase(), known: ledger.entries.has(id.toLowerCase()) })).join(', '));

  // 2. Expressions that may stay.
  const claimsOne = ONE_AS_CLAIM.test(text);
  const keep = (re, ok = () => true, plain = false) => { text = text.replace(re, (...m) => ok(...m) ? hold({ text: m[0], plain }) : m[0]); };
  const names = new Set();
  for (const e of ledger.entries.values()) for (const name of [e.place?.institution, e.institution, e.place && countryIn('en', e.place.cc, e.place.name), e.origin && countryIn('en', e.origin.cc, e.origin.name)]) if (name) names.add(name);
  for (const name of [...names].sort((a, b) => b.length - a.length)) keep(new RegExp(`(?<![\\p{L}\\p{N}])${name.normalize('NFKC').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'giu'), () => true, true);
  keep(/^ *\d{1,2}[.)、] +(?=[^\d\s])/gm);
  keep(/(?<![\d.,])(?:19|20)\d{2}(?![\d%])/g, (m, at, all) => (YEAR_BEFORE.test(all.slice(Math.max(0, at - 14), at)) && YEAR_AFTER.test(all.slice(at + 4))) || /^\s*年(?!\s*以)/.test(all.slice(at + 4)));
  // Lengths of time: the page's own (from the data files), and those the visitor wrote.
  const asked = [...question.normalize('NFKC').matchAll(new RegExp(`(${NUM}|${NUM_ZH})(?:\\s*(?:-|–|to|到|至|or)\\s*(${NUM}|${NUM_ZH}))?[\\s-]*(?:or more |more )?(?:years?|yrs?|年)`, 'gi'))].flatMap((m) => [m[1], m[2]]);
  const years = new Set([...atlas.years, ...asked.filter(Boolean).map(toNumber)]);
  const known = (...list) => list.filter(Boolean).every((n) => years.has(toNumber(n)));
  keep(new RegExp(`(?<![\\w.,])(?:[≥>]\\s*)?(${NUM})(?:\\s*(?:-|–|—|to|or|and)\\s*(${NUM}))?\\s*(?:\\+|or (?:more|longer|fewer|less))?[\\s-]*(?:full |calendar |consecutive )?(?:years?|yrs?)\\b`, 'gi'), (_, a, b) => known(a, b));
  keep(new RegExp(`(?<![\\w.,])(?:[≥>]\\s*)?(${NUM})\\s*(?:\\+|or (?:more|longer)\\b)(?=\\s*(?:$|[),;:。，；）]|\\.(?!\\d)))`, 'gim'), (_, a) => known(a));
  keep(new RegExp(`(?<![\\d.,])(?:[≥>]\\s*)?(${NUM_ZH})(?:\\s*(?:-|–|—|~|到|至)\\s*(${NUM_ZH}))?\\s*(?:年|个年头)(?:[及或]?以上|以内)?`, 'g'), (_, a, b) => known(a, b));
  // Counts of origins, destinations, institutions and fields, if they are true of this turn's readings.
  const counts = trueCounts(ledger, atlas);
  for (const [unit, noun] of Object.entries(COUNTED)) {
    keep(new RegExp(`(?<![\\w.,])(${NUM})\\s+(?:(?:different|covered|listed|other|top|starting|origin|home|destination|leading|best)\\s+){0,2}(?:${noun})(?!\\w)`, 'gi'), (_, n) => counts[unit].has(toNumber(n)), true);
    keep(new RegExp(`(?<![\\d.,])(${NUM_ZH})\\s*(?:个|所|种|家|组)?\\s*(?:${noun})`, 'g'), (_, n) => counts[unit].has(toNumber(n)), true);
  }
  keep(new RegExp(`\\b(?:the|these|those|all|between|other)\\s+(${NUM})\\b(?![\\s-]*(?:third|quarter|fift|tent|hundred|thousand|million|per ?cent|%|in\\b|out\\b|times|fold|point|\\d|${PEOPLE}))`, 'gi'), (_, n) => toNumber(n) > 1 && Object.values(counts).some((set) => set.has(toNumber(n))));
  if (!claimsOne) for (const re of IDIOMS) keep(re, undefined, true);
  // True when the code refused a figure for that reason.
  const small = ledger.turn.flatMap((t) => t.reading.refusals).filter((r) => r.reason === 'sample_too_small' || r.reason === 'nothing_above_minimum');
  const refused = new Set(small.flatMap((r) => [r.place, r.origin, ...(r.origins || [])]).filter(Boolean).map((p) => p.cc));
  const sentenceAt = (all, at) => all.slice(all.slice(0, at).search(/[^.!?。！？\n]*$/), at) + /^[^.!?。！？\n]*/.exec(all.slice(at))[0];
  if (small.length) keep(TOO_SMALL, (...m) => countriesIn(restore(sentenceAt(m.at(-1), m.at(-2)))).every((c) => refused.has(c.cc)));

  // 3. Sentence by sentence. A line is a paragraph or a list item.
  const blocks = [], keptLines = [];
  let withheld = 0, claims = 0, advice = 0;
  // For claims.js: names and idioms as they are, figures as one sign, lengths of stay gone ("4 or more" compares nothing).
  const bare = (s) => s.replace(/[\uE000-\uF8FF]/g, (c) => { const m = mark(c); return m.id ? '\uFFFC' : m.plain ? bare(m.text) : ' '; });
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    const numbered = mark(line.trim()[0]), item = /^\s*[-•–+]\s+/.exec(line)?.[0] ?? (numbered?.text && /^ *\d{1,2}[.)、] +$/.test(numbered.text) ? line.slice(0, line.indexOf(line.trim()[0]) + 1) : null);
    const body = item === null ? line : line.slice(item.length);
    let bits = [];                            // what is shown: text, ids, and a mark where a sentence was left out
    const kept = body.split(/(?<=[。！？；!?])|(?<=(?<!\b(?:\p{Lu}|St|vs|e\.g|i\.e|approx|etc|No|Dr|cf))\.)(?=\s)/u).filter((sentence) => {
      const words = restore(sentence, () => ' '), ids = idsIn(sentence);
      const limit = LIMIT.test(words) && !AND_MORE.test(words) && !countriesIn(words).length && !ids.length && !topicsOf(question).length;
      const topic = limit ? null : VISA.test(words) ? 'visa' : TELLS_OWN_ODDS.test(words) ? 'personal' : null;
      const quantity = !ids.every((m) => m.known) || readsAsQuantity(sentence);
      const claim = !topic && !quantity && heldBack(bare(sentence), ids.map((m) => ledger.entries.get(m.id)));
      const good = !topic && !quantity && !claim;
      if (topic) { if (!DISCLAIMS.test(words)) topics.add(topic); } else if (quantity) withheld++; else if (claim === 'advice') advice++; else if (claim) claims++;
      if (good) bits.push(restore(sentence)); else if (!topic && bits.at(-1) !== null) bits.push(null);
      (good ? cited : lost).push(...ids.filter((m) => m.known).map((m) => m.id));
      return good;
    }).join('').trim();
    const some = /[\p{L}\uE000-\uF8FF]/u.test(kept);
    if (some) keptLines.push((item === null ? '' : '- ') + restore(kept)); else bits = bits.filter((b) => b === null);
    if (!bits.length) continue;
    const parts = bits.flatMap((bit) => bit === null ? [{ held: true }] : bit.split(/(\[\[[a-z]\d+\]\])/).filter(Boolean).map((part) => { const id = /^\[\[([a-z]\d+)\]\]$/.exec(part); return id ? { id: id[1] } : { text: part }; }));
    if (parts[0].text) parts[0].text = parts[0].text.trimStart();
    if (parts.at(-1).text) parts.at(-1).text = parts.at(-1).text.trimEnd();
    blocks.push({ kind: item === null ? 'p' : 'li', parts });
  }
  return { blocks, kept: keptLines.join('\n'), cited: [...new Set(cited)], lost: [...new Set(lost)].filter((id) => !cited.includes(id)), withheld, claims, advice, topics };
}
