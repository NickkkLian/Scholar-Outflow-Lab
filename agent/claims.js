// What a sentence of the model says about the figures, apart from numbers (guard.js looks after those).
//
// A right figure can still be misquoted: "more stayed in Germany" beside two correct rates. Whether prose agrees with
// the ranges cannot be decided in general, so the model does not get to say it. Code works out every comparison from
// the ranges (finding.js) and writes it first. A sentence of the model that compares, grades or explains the figures
// is held back, whether it agrees or not, and so is one that puts a figure beside the wrong place or outcome.
import { countriesIn } from './places.js';

const COMPARES = new RegExp([
  '\\b(?:higher|highest|lower|lowest|more|most|less|least|fewer|fewest|greater|greatest|larger|largest|smaller|smallest|bigger|biggest|better|best|worse|worst|stronger|strongest|weaker|weakest|longer|longest|easier|harder|likelier)\\b',
  '\\b(?:above|below|ahead|behind|beats?|beaten|leads?|leading|led|tops?|topped|trails?|trailing|lags?|wins?|loses?|exceeds?|exceeded|surpass\\w*|out(?:rank|perform|pace|strip|number|do|weigh)\\w*|overtak\\w+|(?:come|comes|came|rank|ranks|ranked|is|are) (?:first|last)|(?:first|last) place|runner-up|prefer\\w*|over (?=\\p{Lu}))\\b',
  '\\b(?:differ\\w*|gaps?|similar\\w*|same|equal\\w*|comparable|alike|identical|overlap\\w*|apart|distinguish\\w*|tied?|versus|vs|compared|contrast|unlike|whereas|clear\\w*|significant\\w*|marked\\w*|notabl\\w+|slight\\w*|substantial\\w*|considerabl\\w+|even)\\b',
  '更|最(?!后|近)|比(?!例|如|率|较)|高于|低于|多于|少于|大于|小于|超过|胜过|不如|不及|领先|落后|优于|差别|差距|差异|不同|区别|相近|相同|相似|一样|类似|接近|重叠|明显|显著|稍|略|远远',
].join('|'), 'iu');
const GRADES = new RegExp([
  '\\b(?:high|low|strong\\w*|weak\\w*|large\\w*|small|big|good|well|poor\\w*|great|bad\\w*|many|much|few|several|rare\\w*|seldom|hardly|often|frequent\\w*|usual\\w*|typical\\w*|general\\w*|common\\w*|main\\w*|largely|likely|unlikely|tend\\w*|popular|attractive|safe\\w*|easy|easily|difficult|hard|always|never|only a|all|none|every)\\b',
  '很|太(?!平洋|阳)|[较偏][大小]|高(?!校|等)|低|多(?!年)|少(?!数)|大量|常(?!见问题)|往往|通常|一般|容易|难|倾向|总是|从不|都|全部|所有|强|弱',
].join('|'), 'iu');
const EXPLAINS = /\b(?:because|due to|thanks to|driven by|explain\w*|caused?|reflects?|as a result|therefore|which means|suggests?|shows? that|indicat\w+|impl(?:y|ies)|proves?)\b|因为|由于|所以|因此|说明|表明|意味|反映|导致/iu;

// Which place to choose is the reader's own decision, and nothing in the atlas supports advice.
const ADVISES = /\b(?:recommend\w*|advis\w+|choose|chose|pick|go to|right (?:place|choice|country)|suit(?:s|ed|able)|ideal|favou?r\w*|attract\w*|welcom\w+|love[sd]?|avoid\w*)\b|推荐|推薦|建议|建議|适合|適合|首选|首選|胜出|吸引|欢迎|值得|应该去|不要去/iu;

const OUTCOME_WORDS = {
  stay: /\bstay(?:s|ed|ing|ers?)?\b|\bremain\w*\b|\bsettle\w*\b|\bkeep(?:s|ing)?\b|\bkept\b|\bretain\w*\b|留下|留任|留在|留住/iu, ret: /\breturn\w*\b|\b(?:go|goes|went|gone|going|came|come|move[ds]?) (?:back|home)\b|回流|回国|返回|归国/iu,
  dual: /\bboth countries\b|\bdual\b|两国任职|双挂/iu, onward: /\bthird countr(?:y|ies)\b|\bonward\b|\bmoved? on\b|\belsewhere\b|转道|第三国/iu,
};
// "Affiliated in X" says "stayed" when X is the destination and "returned" when X is the starting country.
const AFFILIATED = /\baffiliated (?:only |solely )?(?:in|with)\b|任职/iu;
function affiliatedIn(words, from, to, countries) {
  const m = AFFILIATED.exec(words.slice(from, to));
  if (!m) return null;
  const start = from + m.index, end = start + m[0].length, before = countries.findLast((c) => c.at < start);
  return m[0] === '任职' && before && start - before.at <= 6 ? before : countries.find((c) => c.at >= end && c.at < to) || null;
}
const ABOUT_FIGURES = /\b(?:rates?|shares?|percentages?|figures?|numbers?|samples?|ranges?|affiliat\w+|leave|leaves|left|researchers?|scholars?|people|there|here|they|them|both|former|latter|it|countr(?:y|ies)|universit(?:y|ies)|institutions?|destinations?|places?|origins?)\b|两国|国家|大学|机构|目的地|起点|比例|比率|数字|样本|人数|范围|区间|任职|离开|研究者|学者|那里|这里|前者|后者|两者|他们/iu;

// words: the sentence with every figure as \uFFFC; figures: the entries of those figures, in order.
// Returns null, or why the sentence is held back: "claim" (compares, grades, explains), "advice" or "mismatch".
export function heldBack(words, figures) {
  const countries = countriesIn(words), said = Object.keys(OUTCOME_WORDS).filter((o) => OUTCOME_WORDS[o].test(words));
  const aboutData = figures.length || countries.length || said.length || ABOUT_FIGURES.test(words);
  if (aboutData && [COMPARES, GRADES, EXPLAINS].some((re) => re.test(words))) return 'claim';
  if ((figures.length || countries.length) && ADVISES.test(words)) return 'advice';
  let at = -1;
  for (const f of figures) {
    at = words.indexOf('\uFFFC', at + 1);
    if (f.type !== 'rate') continue;
    // What is said of this figure stands between the figure before it and the one after it.
    const next = words.indexOf('\uFFFC', at + 1), where = affiliatedIn(words, words.lastIndexOf('\uFFFC', at - 1) + 1, next < 0 ? words.length : next, countries);
    const means = where && { [f.place.cc]: 'stay', [f.origin.cc]: 'ret' }[where.cc];
    if (means ? means !== f.outcome && !said.includes(f.outcome) : said.length && !said.includes(f.outcome)) return 'mismatch';
    // The country named last before the figure, or first after it, has to be the figure's own place or origin.
    const near = countries.findLast((c) => c.at < at) || countries.find((c) => c.at > at);
    if (near && near.cc !== f.place.cc && near.cc !== f.origin.cc) return 'mismatch';
  }
  return null;
}
