// What the code itself tells the reader about an answer, in both languages: what is not in the data and why, and what
// was left out. The model does not write these, so they appear also when it says something else.
import '../atlas-shared.js';
import { placeName, withThe } from './ledger.js';
const { countryIn, fieldIn, stayIn, wording } = globalThis.AtlasShared;

const upper = (text) => text[0].toUpperCase() + text.slice(1);
const untagged = (html) => html.replace(/<[^>]+>/g, '');
const names = (lang, list) => list.map((x) => countryIn(lang, x.cc, x.name)).join(lang === 'zh' ? '、' : ', ');
const regions = { en: new Intl.DisplayNames(['en'], { type: 'region' }), zh: new Intl.DisplayNames(['zh'], { type: 'region' }) };
// "Iran (39 people)"
const counted = (lang, list) => list.map((x) => countryIn(lang, x.cc, x.name) + (x.n === undefined ? '' : lang === 'zh' ? `（${x.n.toLocaleString('en-US')} 人）` : ` (${x.n.toLocaleString('en-US')} ${x.n === 1 ? 'person' : 'people'})`)).join(lang === 'zh' ? '、' : ', ');
const asked = (lang, a) => a.cc ? (globalThis.AtlasShared.COUNTRY_ZH[a.cc] && lang === 'zh' ? countryIn('zh', a.cc) : regions[lang].of(a.cc.toUpperCase())) : (lang === 'zh' ? `「${a.text}」` : `“${a.text}”`);

const REFUSALS = {
  en: {
    origin_not_covered: (r) => `${upper(asked('en', r.asked))} is not one of the ${r.covered.length} origins this atlas follows. These are:`,
    destination_not_in_data: (r) => `There is no figure for ${withThe('en', asked('en', r.asked))} as a destination${r.origin ? ` for researchers from ${names('en', [r.origin])}` : ''}.`,
    sample_too_small: (r) => `Too few people in the sample for a rate, ${stayIn('en', r.stay)} in ${withThe('en', placeName('en', r.place))}: from ${counted('en', r.origins)}. A rate needs ${r.floor}.`,
    institution_not_listed: (r) => `${asked('en', r.asked)} is not listed for researchers from ${names('en', [r.origin])}. The atlas lists an institution only when at least ${r.floor} of them are in the sample.`,
    institution_unclear: (r) => `${asked('en', r.asked)} can mean several institutions: ${r.options.join('; ')}. Ask again with the full name.`,
    field_unknown: (r) => `${asked('en', r.asked)} is not a field in this data. Its fields are broad, such as Engineering, Medicine or Chemistry.`,
    no_institution_in_country: (r) => `No institution in ${withThe('en', asked('en', r.asked))} is listed for researchers from ${names('en', [r.origin])}. The atlas lists an institution only when at least ${r.floor} of them are in the sample.`,
    nothing_above_minimum: (r) => `No institution${r.place ? ` in ${withThe('en', names('en', [r.place]))}` : ''} has enough researchers from ${names('en', [r.origin])}${r.field ? ` in ${r.field}` : ''} in the sample for a figure.`,
    no_field_sample: (r) => `No single field at ${r.place.institution} has enough people in the sample for a figure of its own.`,
    visa: () => 'The atlas counts where researchers were last affiliated, read from authorship records. It holds nothing on visas, permits or one person’s chances.',
    personal: () => untagged(wording.en.noForecast),
  },
  zh: {
    origin_not_covered: (r) => `${asked('zh', r.asked)}不在图集追踪的 ${r.covered.length} 个来源里。这 ${r.covered.length} 个是：`,
    destination_not_in_data: (r) => `没有${r.origin ? `从${names('zh', [r.origin])}出发的研究者` : ''}以${asked('zh', r.asked)}为目的地的数字。`,
    sample_too_small: (r) => `样本人数太少，不给比例：在${placeName('zh', r.place)} ${stayIn('zh', r.stay)}，来自${counted('zh', r.origins)}。至少需要 ${r.floor} 人。`,
    institution_not_listed: (r) => `从${names('zh', [r.origin])}出发的数据里没有列出${asked('zh', r.asked)}。样本中至少有 ${r.floor} 人的机构才会列出。`,
    institution_unclear: (r) => `${asked('zh', r.asked)}可能指几所机构：${r.options.join('；')}。请用全名再问一次。`,
    field_unknown: (r) => `这份数据里没有${asked('zh', r.asked)}这个学科。学科分得很粗，例如工程、医学、化学。`,
    no_institution_in_country: (r) => `从${names('zh', [r.origin])}出发的数据里没有列出${asked('zh', r.asked)}的机构。样本中至少有 ${r.floor} 人的机构才会列出。`,
    nothing_above_minimum: (r) => `${r.place ? names('zh', [r.place]) : ''}没有哪所机构的样本里有足够多从${names('zh', [r.origin])}出发${r.field ? `、${fieldIn('zh', r.field)}学科` : ''}的研究者，给不出数字。`,
    no_field_sample: (r) => `${r.place.institution} 没有哪个学科的样本够多，给不出分学科的数字。`,
    visa: () => '图集统计的是科研人员最后的任职地，来自论文署名记录。它不包含签证、许可，也不判断某个人的机会。',
    personal: () => untagged(wording.zh.noForecast),
  },
};
export const refusalText = (lang, refusal) => REFUSALS[lang][refusal.reason](refusal);
// The same with the covered countries written out, where nothing beside the text lists them.
export const refusalInFull = (lang, r) => refusalText(lang, r) + (r.covered ? `${lang === 'zh' ? '' : ' '}${names(lang, r.covered)}${lang === 'zh' ? '。' : '.'}` : '');

export const SAY = {
  en: {
    notInData: 'Not in this data:', removed: 'sentence removed', withheld: (n) => `${n === 1 ? 'One sentence was' : `${n} sentences were`} removed: the model wrote a number itself, without a sample size and a range.`, advice: (n) => `${n === 1 ? 'One sentence was' : `${n} sentences were`} removed: the atlas gives no advice on where to go.`, claims: (n) => `${n === 1 ? 'One sentence was' : `${n} sentences were`} removed: how figures compare is worked out from their ranges, not by the model.`, noReading: 'This answer used no figure from the atlas.',
    answered: (name) => `${name} answered`, noFigure: 'An answer without figures', declined: 'Not asked. Nothing was sent.',
    partnerSays: (name) => `${name} answered. These are its own words, not figures of this atlas:`, partnerEmpty: (name) => `${name} gave no answer.`,
  },
  zh: {
    notInData: '不在这份数据里：', removed: '已移除一句', withheld: (n) => `移除了 ${n} 句话：里面的数字是模型自己写的，没有样本量，也没有估计范围。`, advice: (n) => `移除了 ${n} 句话：这份数据不能告诉你该去哪里。`, claims: (n) => `移除了 ${n} 句话：数字之间谁高谁低是按估计范围算出来的，不由模型来说。`, noReading: '这个回答没有用到本图集的数字。',
    answered: (name) => `${name} 的回答`, noFigure: '没有用到数字的回答', declined: '没有询问，什么都没有发出。',
    partnerSays: (name) => `${name} 的回答。以下是对方的原话，不是本图集的数字：`, partnerEmpty: (name) => `${name} 没有给出回答。`,
  },
};
