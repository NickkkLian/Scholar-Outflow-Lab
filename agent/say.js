// Every sentence of an answer that is not the finding (finding.js), in both languages. The model writes none of them:
// it returns ids, and what an id stands for is written here.
import '../atlas-shared.js';
const { COUNTRY_ZH, caveatIn, countryIn, fieldIn, percent, stayIn, wording } = globalThis.AtlasShared;

const amount = (n) => n.toLocaleString('en-US'), upper = (text) => text[0].toUpperCase() + text.slice(1);
const names = (lang, list) => list.map((x) => countryIn(lang, x.cc, x.name)).join(lang === 'zh' ? '、' : ', ');
export const placeName = (lang, place) => place.institution || countryIn(lang, place.cc, place.name);
// "in the United States"
export const withThe = (lang, name) => lang === 'en' && /^(?:United|Netherlands|Philippines)/.test(name) ? `the ${name}` : name;
// Who was counted: "researchers from Iran who worked in Canada for 4 or more years, in Engineering"
export function researchers(lang, { origin, place, stay, field }) {
  const from = countryIn(lang, origin.cc, origin.name), where = place && countryIn(lang, place.cc, place.name), years = stayIn(lang, stay);
  return lang === 'zh' ? `从${from}出发、在${where || '境外'}工作 ${years}的${field ? fieldIn(lang, field) + '学科' : ''}研究者` : `researchers from ${from} who worked ${where ? `in ${withThe(lang, where)}` : 'abroad'} for ${years}${field ? `, in ${field}` : ''}`;
}
// What a list holds: institutions, or only universities, or only research institutes.
const KINDS = { en: { '': ['institution', 'institutions'], edu: ['university', 'universities'], inst: ['research institute', 'research institutes'] }, zh: { '': ['机构', '机构'], edu: ['大学', '大学'], inst: ['研究所', '研究所'] } };
export const kindIn = (lang, kind, n) => KINDS[lang][kind || ''][n === 1 || n === '1' ? 0 : 1];
const people = (lang, n) => lang === 'zh' ? `${amount(n)} 人` : `${amount(n)} ${n === 1 ? 'person' : 'people'}`;

// ---------- a figure ----------
// Its line, whole: the name never stands apart from its own value. more.origin and more.stay: what the title of the
// answer does not say for this figure.
export function lineOf(lang, f, more = {}) {
  const zh = lang === 'zh', { institution } = f.place, from = countryIn(lang, f.origin.cc, f.origin.name), country = countryIn(lang, f.place.cc, f.place.name), there = withThe(lang, country);
  const where = institution ? [institution, more.origin && (zh ? `从${from}出发` : `from ${from}`)] : [more.origin ? (zh ? `从${from}到${country}` : `From ${from} to ${there}`) : country];
  const said = zh ? { stay: institution ? `留在${country}` : '留下', dual: '在两国任职', ret: `回到${from}`, onward: '去了第三国' }
    : { stay: institution ? `stayed in ${there}` : 'stayed', dual: 'held posts in both countries', ret: `returned to ${from}`, onward: 'moved on to a third country' };
  const range = `${percent(f.range[0]).replace('%', '')}\u2060–\u2060${percent(f.range[1])}`;
  return {
    name: [...where, f.field && fieldIn(lang, f.field), more.stay && stayIn(lang, f.stay)].filter(Boolean).join(zh ? '，' : ', '),
    value: percent(f.value), said: said[f.outcome], tail: zh ? `（${range}，${people(lang, f.n)}）` : `(${range}, ${people(lang, f.n)})`,
  };
}
// The same in one piece, for other sites and for a figure under the pointer.
export function quoteOf(lang, f) {
  const zh = lang === 'zh';
  return `${percent(f.value)} (${[
    wording[lang].out[f.outcome], `${countryIn(lang, f.origin.cc, f.origin.name)} → ${placeName(lang, f.place)}`, f.field && fieldIn(lang, f.field), stayIn(lang, f.stay),
    zh ? `样本 ${people(lang, f.n)}` : `sample ${amount(f.n)}`, `${zh ? '95% 区间' : '95% range'} ${percent(f.range[0])}–${percent(f.range[1])}`,
  ].filter(Boolean).join(' · ')})`;
}

// ---------- a passage about the data ----------
const PASSAGES = {
  en: {
    origins: (v, p) => `The atlas follows researchers from ${v} starting countries: ${names('en', p.list)}.`,
    destinations: (v, p) => `For ${researchers('en', p)}, ${v} ${v === '1' ? 'destination has' : 'destinations have'} enough people in the sample for a rate.`,
    institutions: (v, p) => `For ${researchers('en', p)}, ${v} ${kindIn('en', p.kind, v)} ${v === '1' ? 'has' : 'have'} enough people in the sample for a rate.`,
    authors_sampled: (v, p) => `${v} authors from ${names('en', [p.origin])} were sampled.`, movers: (v, p) => `${v} of the sampled authors from ${names('en', [p.origin])} later worked abroad.`,
    minimum_country: (v) => `A country gets a rate only with at least ${v} people in the sample.`, minimum_institution: (v) => `A university gets a rate only with at least ${v} people in the sample.`,
    years_followed: (v) => `Everybody counted was followed for at least ${v} years after arriving.`, last_arrival: (v) => `The last year of arrival counted is ${v}.`, generated: (v, p) => `The data file for researchers from ${names('en', [p.origin])} was made on ${v}.`,
    tier: (v, p) => `${p.institution} is in group ${v} for researchers from ${names('en', [p.origin])}, worked out on stays of ${stayIn('en', p.stay)}. R1 is the highest of four groups.`, rank: (v, p) => `${p.institution} is number ${v} in the list of institutions for researchers from ${names('en', [p.origin])}, worked out on stays of ${stayIn('en', p.stay)}.`,
    outcomes: () => `Four outcomes are counted: ${Object.values(wording.en.legend).join('; ')}.`, stays: (v, p) => `Lengths of stay: ${p.list.map((s) => stayIn('en', s)).join('; ')}.`, caveat: (v, p) => `${caveatIn('en', p.text)}.`,
  },
  zh: {
    origins: (v, p) => `图集追踪从 ${v} 个国家出发的研究者：${names('zh', p.list)}。`,
    destinations: (v, p) => `${researchers('zh', p)}中，有 ${v} 个目的地的样本够多，可以给出比例。`,
    institutions: (v, p) => `${researchers('zh', p)}中，有 ${v} 所${kindIn('zh', p.kind)}的样本够多，可以给出比例。`,
    authors_sampled: (v, p) => `从${names('zh', [p.origin])}抽取了 ${v} 位作者。`, movers: (v, p) => `从${names('zh', [p.origin])}抽取的作者里，${v} 位后来在境外工作过。`,
    minimum_country: (v) => `样本至少有 ${v} 人的国家才给出比例。`, minimum_institution: (v) => `样本至少有 ${v} 人的大学才给出比例。`,
    years_followed: (v) => `计入的每个人在到达之后都至少观察了 ${v} 年。`, last_arrival: (v) => `计入的最晚到达年份是 ${v} 年。`, generated: (v, p) => `从${names('zh', [p.origin])}出发的研究者，数据文件生成于 ${v}。`,
    tier: (v, p) => `在从${names('zh', [p.origin])}出发的研究者中，${p.institution} 属于 ${v} 组（按工作 ${stayIn('zh', p.stay)}的人计算）。四组里 R1 最高。`, rank: (v, p) => `在从${names('zh', [p.origin])}出发的机构名单里，${p.institution} 排第 ${v}（按工作 ${stayIn('zh', p.stay)}的人计算）。`,
    outcomes: () => `统计四种去向：${Object.values(wording.zh.legend).join('；')}。`, stays: (v, p) => `停留时长分为：${p.list.map((s) => stayIn('zh', s)).join('；')}。`, caveat: (v, p) => `${p.text.replace(/\*\*/g, '')}。`,
  },
};
export const passageIn = (lang, p) => PASSAGES[lang][p.unit](typeof p.value === 'number' && p.unit !== 'last_arrival' ? amount(p.value) : p.value, p);

// ---------- a next step ----------
export function stepLabel(lang, { view, words }) {
  if (words.text) return words.text[lang];
  const zh = lang === 'zh', { origin, places = [], several, field, stay, country, institutions } = words, from = origin && countryIn(lang, origin.cc, origin.name), there = places.map((p) => countryIn(lang, p.cc, p.name));
  if (country) return countryIn(lang, country.cc, country.name);
  const what = {
    dest: () => several ? (zh ? `这 ${several} 个目的地` : `These ${several} destinations`) : !there.length ? (zh ? `从${from}出发的所有目的地` : `All destinations from ${from}`) : (origin ? (zh ? `从${from}到` : `From ${from} to `) : '') + there.map((x) => origin ? withThe(lang, x) : x).join(zh ? '、' : ' or '),
    from: () => zh ? `${there[0]}：${view.of.length ? '按出发国比较' : '所有出发国'}` : `${there[0]}${view.of.length ? ', by starting country' : ': all starting countries'}`,
    inst: () => !there.length ? (zh ? `从${from}出发的大学名单` : `Universities, from ${from}`) : zh ? there[0] + (field ? `：${fieldIn(lang, field)}学科` : '的大学') : `${field || 'Universities'} in ${withThe(lang, there[0])}`,
    at: () => institutions.join(zh ? '、' : ' or '),
  }[view.kind]();
  return stay ? `${what}${zh ? '，' : ', '}${stayIn(lang, stay)}` : what;
}

// ---------- why there is no figure ----------
const regions = { en: new Intl.DisplayNames(['en'], { type: 'region' }), zh: new Intl.DisplayNames(['zh'], { type: 'region' }) };
// "Iran (39 people)"
const counted = (lang, list) => list.map((x) => countryIn(lang, x.cc, x.name) + (x.n === undefined ? '' : lang === 'zh' ? `（${people(lang, x.n)}）` : ` (${people(lang, x.n)})`)).join(lang === 'zh' ? '、' : ', ');
// What was asked for: a country by its name, the visitor's own words in quotation marks, or neither.
const asked = (lang, a, neither) => a.cc ? (COUNTRY_ZH[a.cc] && lang === 'zh' ? COUNTRY_ZH[a.cc] : regions[lang].of(a.cc.toUpperCase())) : a.text ? (lang === 'zh' ? `「${a.text}」` : `“${a.text}”`) : neither;
const REFUSALS = {
  en: {
    origin_not_covered: (r) => `${upper(asked('en', r.asked, 'That country'))} is not one of the ${r.covered.length} starting countries this atlas follows. These are:`,
    destination_not_in_data: (r) => `There is no figure for ${withThe('en', asked('en', r.asked, 'that place'))} as a destination${r.origin ? ` for researchers from ${names('en', [r.origin])}` : ''}.`,
    sample_too_small: (r) => `Too few people in the sample for a rate, ${stayIn('en', r.stay)} in ${withThe('en', placeName('en', r.place))}: from ${counted('en', r.origins)}. A rate needs ${r.floor}.`,
    institution_not_listed: (r) => `${asked('en', r.asked, 'That institution')} is not listed for researchers from ${names('en', [r.origin])}. The atlas lists an institution only when the sample has at least ${r.floor} of them who worked there for ${stayIn('en', r.stay)}.`,
    institution_unclear: (r) => `${asked('en', r.asked, 'That name')} can mean several institutions: ${r.options.join('; ')}. Ask again with the full name.`,
    field_unknown: (r) => `${asked('en', r.asked, 'That')} is not a field in this data. Its fields are broad, such as Engineering, Medicine or Chemistry.`,
    no_institution_in_country: (r) => `No ${kindIn('en', r.kind, 1)} in ${withThe('en', asked('en', r.asked, 'that country'))} is listed for researchers from ${names('en', [r.origin])}. The atlas lists an institution only when the sample has at least ${r.floor} of them who worked there for ${stayIn('en', r.stay)}.`,
    nothing_above_minimum: (r) => `No ${kindIn('en', r.kind, 1)}${r.place ? ` in ${withThe('en', names('en', [r.place]))}` : ''} has enough researchers from ${names('en', [r.origin])} in the sample for a figure: ${r.field ? `${r.field}, ` : ''}${stayIn('en', r.stay)}.`,
    no_field_sample: (r) => `No single field at ${r.place.institution} has enough researchers from ${names('en', [r.origin])} in the sample for a figure of its own: ${stayIn('en', r.stay)}.`,
  },
  zh: {
    origin_not_covered: (r) => `${asked('zh', r.asked, '这个国家')}不在图集追踪的 ${r.covered.length} 个出发国里。这 ${r.covered.length} 个是：`,
    destination_not_in_data: (r) => `没有${r.origin ? `从${names('zh', [r.origin])}出发的研究者` : ''}以${asked('zh', r.asked, '这个地方')}为目的地的数字。`,
    sample_too_small: (r) => `样本人数太少，不给比例：在${placeName('zh', r.place)} ${stayIn('zh', r.stay)}，来自${counted('zh', r.origins)}。至少需要 ${r.floor} 人。`,
    institution_not_listed: (r) => `从${names('zh', [r.origin])}出发的数据里没有列出${asked('zh', r.asked, '这所机构')}。样本中至少有 ${r.floor} 人在那里工作 ${stayIn('zh', r.stay)}的机构才会列出。`,
    institution_unclear: (r) => `${asked('zh', r.asked, '这个名称')}可能指几所机构：${r.options.join('；')}。请用全名再问一次。`,
    field_unknown: (r) => `这份数据里没有${asked('zh', r.asked, '这')}个学科。学科分得很粗，例如工程、医学、化学。`.replace('」个', '」这个'),
    no_institution_in_country: (r) => `从${names('zh', [r.origin])}出发的数据里没有列出${asked('zh', r.asked, '这个国家')}的${kindIn('zh', r.kind)}。样本中至少有 ${r.floor} 人在那里工作 ${stayIn('zh', r.stay)}的机构才会列出。`,
    nothing_above_minimum: (r) => `${r.place ? names('zh', [r.place]) : ''}没有哪所${kindIn('zh', r.kind)}的样本里有足够多从${names('zh', [r.origin])}出发${r.field ? `、${fieldIn('zh', r.field)}学科` : ''}、工作 ${stayIn('zh', r.stay)}的研究者，给不出数字。`,
    no_field_sample: (r) => `${r.place.institution} 没有哪个学科的样本里有足够多从${names('zh', [r.origin])}出发、工作 ${stayIn('zh', r.stay)}的研究者，给不出分学科的数字。`,
  },
};
export const refusalText = (lang, refusal) => REFUSALS[lang][refusal.reason](refusal);
// The same with the covered countries written out, where nothing beside the text lists them.
export const refusalInFull = (lang, r) => refusalText(lang, r) + (r.covered ? `${lang === 'zh' ? '' : ' '}${names(lang, r.covered)}${lang === 'zh' ? '。' : '.'}` : '');

// ---------- a reply where no figure answers ----------
export const REPLIES = {
  r_start: {
    en: { title: 'Which country did you start in?', text: 'The atlas follows researchers who first published in one of these 13 countries. Pick yours:' },
    zh: { title: '你从哪个国家起步？', text: '图集追踪的是最早在这 13 个国家发表论文的研究者。请选一个：' },
  },
  r_none: {
    en: { title: 'Not in this data', text: 'The atlas has no figure on that. It counts where researchers were last affiliated, read from the author lines of their papers.' },
    zh: { title: '这份数据里没有', text: '图集里没有这方面的数字。它统计的是研究者最后的任职地，来自论文的作者署名。' },
  },
  r_elsewhere: {
    en: { title: 'Not from this atlas', text: 'A number from elsewhere cannot be confirmed here. This page shows only what the atlas itself counted.' },
    zh: { title: '不是本图集的数字', text: '别处的数字在这里无法核实。本页只显示图集自己统计出来的结果。' },
  },
  r_about: {
    en: { title: 'What this atlas can answer', text: 'The atlas shows where researchers from 13 countries were last affiliated after working abroad: by country, by university and by length of stay. For example:' },
    zh: { title: '这个图集能回答什么', text: '图集显示来自 13 个国家的研究者出国工作之后，最后在哪里任职：按国家、按大学、按停留时长。例如：' },
  },
  r_thanks: {
    en: { title: 'You are welcome', text: 'Ask about another country or university whenever you like.' },
    zh: { title: '不客气', text: '随时可以再问别的国家或大学。' },
  },
};

export const SAY = {
  en: {
    always: 'Shares of sampled researchers. Nothing here is about visas or one person’s chances.', about: 'What this data is', notInData: 'Not in this data',
    answered: (name) => `${name} answered`, partnerEmpty: (name) => `${name} gave no answer`, declined: 'Not asked. Nothing was sent.',
  },
  zh: {
    always: '这里是抽样研究者的比例，与签证或某个人的机会无关。', about: '这些数据是什么', notInData: '这份数据里没有',
    answered: (name) => `${name} 的回答`, partnerEmpty: (name) => `${name} 没有给出回答`, declined: '没有询问，什么都没有发出。',
  },
};
