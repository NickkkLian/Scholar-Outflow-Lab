// Turns what a visitor or the model calls a country, an institution or a field into the code the data files use.
import '../atlas-shared.js';
const { COUNTRY_ZH, FIELD_ZH } = globalThis.AtlasShared;

export const plain = (text) => String(text ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
  .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

// Names people use that neither the data files nor the language tables of the browser carry.
const ALSO = {
  us: ['usa', 'america', 'the us', 'united states of america', 'the united states', 'the states'], gb: ['uk', 'the uk', 'britain', 'great britain', 'england'],
  kr: ['korea', 'republic of korea'], cn: ['china', 'prc', 'mainland china', '中国', '大陆'], tr: ['turkey'], nl: ['holland', 'the netherlands'],
  hk: ['hong kong', '香港'], tw: ['台湾'], mo: ['macau', 'macao', '澳门'], ae: ['uae'], cz: ['czech republic'], id: ['印度尼西亚'], sa: ['沙特阿拉伯'],
};

const NAMES = new Map();   // plain name -> country code, for every country, covered here or not
for (const lang of ['en', 'zh']) {
  const intl = new Intl.DisplayNames([lang], { type: 'region', fallback: 'none' });
  for (let i = 0; i < 676; i++) {
    // Through Intl.Locale, because retired codes carry a present name too: DD is also called Germany.
    const code = new Intl.Locale('und', { region: String.fromCharCode(65 + Math.floor(i / 26), 65 + i % 26) }).region;
    const name = intl.of(code);
    if (name && !NAMES.has(plain(name))) NAMES.set(plain(name), code.toLowerCase());
  }
}
for (const [cc, name] of Object.entries(COUNTRY_ZH)) NAMES.set(plain(name), cc);
for (const [cc, names] of Object.entries(ALSO)) for (const name of names) NAMES.set(plain(name), cc);

// The country code for a name or a code, or null.
export function countryCode(text) {
  const key = plain(text);
  if (NAMES.has(key)) return NAMES.get(key);
  if (!/^[a-z]{2}$/.test(key)) return null;
  const code = new Intl.Locale('und', { region: key }).region.toLowerCase();
  return [...NAMES.values()].includes(code) ? code : null;
}

// The field label of the data files for an English or Chinese name, or null.
const FIELDS = new Map(Object.entries(FIELD_ZH).flatMap(([en, zh]) => [[plain(en), en], [plain(zh), en]]));
export const fieldLabel = (text) => {
  const key = plain(text);
  if (FIELDS.has(key)) return FIELDS.get(key);
  const near = key.length > 3 ? [...FIELDS].filter(([name]) => name.split(' ').includes(key) || name.startsWith(key)) : [];
  return near.length === 1 ? near[0][1] : null;
};

// The institutions a name can mean: the exact spelling, else the same name in another spelling, else its initials (MIT),
// else every name that contains it.
export function institutionsNamed(institutions, text) {
  const key = plain(text).replace(/^the /, ''), spelled = institutions.filter((it) => it.name === text);
  if (!key || spelled.length) return spelled;
  const named = institutions.map((it) => ({ it, name: plain(it.name).replace(/^the /, '') }));
  const pick = (test) => named.filter(test).map((x) => x.it);
  const exact = pick((x) => x.name === key);
  if (exact.length) return exact;
  const initials = pick((x) => x.name.split(' ').filter((w) => !['of', 'and', 'the', 'for', 'in', 'at', 'de', 'la'].includes(w)).map((w) => w[0]).join('') === key.replace(/ /g, ''));
  if (initials.length && !key.includes(' ')) return initials;
  return pick((x) => key.split(' ').every((w) => x.name.split(' ').includes(w)));
}

// The codes of the countries a text names, in either language. "US" and "UK" only in capitals: "us" is a word too.
const pattern = (names) => names.sort((a, b) => b.length - a.length).join('|'), isHan = (name) => /\p{Script=Han}/u.test(name);
const LATIN = new RegExp(`(?<![\\p{L}\\p{N}])(?:${pattern([...NAMES.keys()].filter((n) => !isHan(n) && n.length > 3))})(?![\\p{L}\\p{N}])`, 'gu');
const HAN = new RegExp(pattern([...NAMES.keys()].filter(isHan)), 'gu');
const SHORT = /(?<![\p{L}\p{N}])(?:U\.?S\.?A?|U\.?K\.?|UAE)(?![\p{L}\p{N}])/gu;
export function countriesIn(text) {
  const found = [...plain(text).matchAll(LATIN), ...String(text).matchAll(HAN), ...String(text).matchAll(SHORT)];
  return [...new Set(found.map(([name]) => countryCode(name.replaceAll('.', ''))).filter(Boolean))];
}

// The route a question names, {origin, places}, or null, from one of the 13 starting countries: "Indian researchers in the UK", "from Iran to Canada", "印度人去英国".
// Where people start is said by the word for the people or by the words around the country, never guessed from two names alone.
const PEOPLE = { br: 'brazilians?', cn: 'chinese', eg: 'egyptians?', id: 'indonesians?', in: 'indians?', ir: 'iranians?', kr: 'koreans?', mx: 'mexicans?', ng: 'nigerians?', pk: 'pakistanis?', ru: 'russians?', tr: 'turkish|turks?', vn: 'vietnamese' };
const PEOPLE_IN = Object.entries(PEOPLE).map(([cc, words]) => [cc, new RegExp(`(?<![\\p{L}\\p{N}])(?:${words})(?![\\p{L}\\p{N}])(?! (?:universit|institut|academ|colleg))`, 'u')]);
export function routeIn(text) {
  const words = plain(text), from = [
    ...PEOPLE_IN.filter(([, people]) => people.test(words)).map(([cc]) => cc),
    ...[...words.matchAll(LATIN)].filter((m) => /(?:^| )from (?:the )?$/.test(words.slice(0, m.index))).map(([name]) => countryCode(name)),
    ...[...String(text).matchAll(HAN)].filter((m) => /从$/.test(text.slice(0, m.index)) || /^(?:人|出发|学生|学者|的?研究|的?博士)/.test(text.slice(m.index + m[0].length))).map(([name]) => countryCode(name)),
  ];
  const [origin, second] = new Set(from.filter((cc) => cc in PEOPLE)), places = countriesIn(text).filter((cc) => cc !== origin);
  return origin && !second && places.length ? { origin, places } : null;
}
