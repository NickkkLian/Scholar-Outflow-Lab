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
    const code = String.fromCharCode(65 + Math.floor(i / 26), 65 + i % 26);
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
  return /^[a-z]{2}$/.test(key) && [...NAMES.values()].includes(key) ? key : null;
}

// The countries a sentence names as a starting point ("from France", "来自法国", "法国的研究者").
export function namedOrigins(text) {
  const source = String(text).normalize('NFKC'), found = new Set();
  const words = ` ${plain(source)} `;
  for (const [name, cc] of NAMES) {
    if (/\p{Script=Han}/u.test(name)) {
      if (new RegExp(`(来自|从)${name}|${name}(籍|的)?(研究者|研究人员|科研人员|学者|博士|博士生|学生|起步)`).test(source)) found.add(cc);
    } else if (name.length > 2 && (words.includes(` from ${name} `) || words.includes(` from the ${name} `))) found.add(cc);
  }
  return [...found];
}

// The field label of the data files for an English or Chinese name, or null.
const FIELDS = new Map(Object.entries(FIELD_ZH).flatMap(([en, zh]) => [[plain(en), en], [plain(zh), en]]));
export const fieldLabel = (text) => {
  const key = plain(text);
  if (FIELDS.has(key)) return FIELDS.get(key);
  const near = key.length > 3 ? [...FIELDS].filter(([name]) => name.split(' ').includes(key) || name.startsWith(key)) : [];
  return near.length === 1 ? near[0][1] : null;
};

// The institutions a name can mean: the exact name, else its initials (MIT), else every name that contains it.
export function institutionsNamed(institutions, text) {
  const key = plain(text).replace(/^the /, '');
  if (!key) return [];
  const named = institutions.map((it) => ({ it, name: plain(it.name).replace(/^the /, '') }));
  const pick = (test) => named.filter(test).map((x) => x.it);
  const exact = pick((x) => x.name === key);
  if (exact.length) return exact;
  const initials = pick((x) => x.name.split(' ').filter((w) => !['of', 'and', 'the', 'for', 'in', 'at', 'de', 'la'].includes(w)).map((w) => w[0]).join('') === key.replace(/ /g, ''));
  if (initials.length && !key.includes(' ')) return initials;
  return pick((x) => key.split(' ').every((w) => x.name.split(' ').includes(w)));
}
