// Names, wording and rounding that the page (index.html), the assistant (agent/) and the reads shared with other
// sites (bridge/) all use, so that there is one copy. A classic script: it sets globalThis.AtlasShared.
(() => {
// English field label (as stored by compute.py / venues.py) -> the Chinese label the 中文 mode shows.
const FIELD_ZH = {
  'Arts & Humanities':'人文艺术','Immunology & Microbiology':'免疫微生物','Veterinary':'兽医',
  'Agricultural & Biological Sciences':'农业生物','Decision Sciences':'决策科学','Chemistry':'化学',
  'Chemical Engineering':'化工','Medicine':'医学','Health Professions':'卫生职业','Dentistry':'口腔',
  'Business & Management':'商管','Earth & Planetary Sciences':'地球科学','Engineering':'工程','Psychology':'心理学',
  'Nursing':'护理','Mathematics':'数学','Materials Science':'材料','Physics & Astronomy':'物理天文',
  'Environmental Science':'环境科学','Biochemistry & Genetics':'生化遗传','Social Sciences':'社会科学',
  'Neuroscience':'神经科学','Economics & Finance':'经济金融','Energy':'能源','Pharmacology & Toxicology':'药学',
  'Computer Science':'计算机','Other':'其他'
};
// Old deep links carry the Chinese label (#inst?field=医学); read them as the English one.
const FIELD_FROM_ZH = Object.fromEntries(Object.entries(FIELD_ZH).map(([en, zh]) => [zh, en]));
// Keyed by a stable prefix of the Chinese sentence emitted by compute.py, so a
// wording tweak upstream degrades to showing the original text instead of lying.
const CAVEAT_EN = [
  ['学术履历代理指标','A proxy built from academic affiliation records — not official visa/immigration statistics, and not immigration or legal advice'],
  ['只覆盖在 OpenAlex','Covers only researchers with authorship records in OpenAlex — not representative of students or skilled migrants overall'],
  ['样本框是「曾在来源国机构署名发表」','The sample frame is people who once published under an origin-country affiliation — those who left before ever publishing at home are simply not in it'],
  ['「留下」= 最后已知署名机构','"Stayed" means the last known affiliation is in that country — it does not mean a work permit or permanent residency'],
  ['「双挂」= 末位同时挂','"Dual" means the final affiliations span both the destination and the origin; very common among Chinese researchers, kept separate so neither side is inflated'],
  ['只统计到达年','Only arrivals early enough to allow a 5-year observation window are counted'],
  ['在目的机构须跨 ≥2 个年份','An affiliation must span ≥2 calendar years to count as "arrived"; 2–3-year stints are mostly visiting scholars — always read with the stay-length strata'],
  ['起步那年就已挂在该国','People already affiliated with the destination in their first year are not counted as movers — otherwise lifelong locals would look like migrants who stayed'],
  ['机构由 OpenAlex 从署名字符串','Institutions are parsed by OpenAlex from affiliation strings; filtered through a ROR + output whitelist, but mismatches remain'],
  ['榜单含高校与研究所','The board includes universities and research institutes (CAS / CNRS / NIH / Academia Sinica etc.). Institute records are noisier — see the whitelist notes in the repo'],
  ['学科取自作者最高频 topic','Field labels come from each author\'s most frequent OpenAlex topic and are coarse — much of computer science lands under "Engineering", so the CS slice under-covers institutions; a classification artifact, not a data gap'],
  ['绝对值会随口径漂移','Absolute values drift with sampling choices — only compare institutions/countries against each other'],
];
// ISO code -> the Chinese name the 中文 mode shows, for every country in the data files. A code not listed here
// shows as the upper-case code.
const COUNTRY_ZH = {
  us:'美国',gb:'英国',ca:'加拿大',au:'澳大利亚',de:'德国',fr:'法国',jp:'日本',sg:'新加坡',hk:'中国香港',tw:'中国台湾',mo:'中国澳门',kr:'韩国',
  nl:'荷兰',ch:'瑞士',se:'瑞典',it:'意大利',es:'西班牙',be:'比利时',dk:'丹麦',no:'挪威',fi:'芬兰',at:'奥地利',ie:'爱尔兰',nz:'新西兰',
  il:'以色列',ru:'俄罗斯',in:'印度',br:'巴西',za:'南非',pt:'葡萄牙',pl:'波兰',cz:'捷克',sa:'沙特',ae:'阿联酋',my:'马来西亚',th:'泰国',
  cn:'中国大陆',ir:'伊朗',tr:'土耳其',mx:'墨西哥',gr:'希腊',hu:'匈牙利',cl:'智利',ar:'阿根廷',vn:'越南',id:'印尼',ph:'菲律宾',pk:'巴基斯坦',
  eg:'埃及',ng:'尼日利亚',
  ag:'安提瓜和巴布达',am:'亚美尼亚',az:'阿塞拜疆',ba:'波斯尼亚和黑塞哥维那',bd:'孟加拉国',bg:'保加利亚',bj:'贝宁',bl:'圣巴泰勒米',by:'白俄罗斯',
  cm:'喀麦隆',co:'哥伦比亚',cr:'哥斯达黎加',cu:'古巴',cy:'塞浦路斯',dz:'阿尔及利亚',ec:'厄瓜多尔',ee:'爱沙尼亚',et:'埃塞俄比亚',gh:'加纳',
  gt:'危地马拉',hr:'克罗地亚',io:'英属印度洋领地',iq:'伊拉克',jo:'约旦',ke:'肯尼亚',kh:'柬埔寨',kw:'科威特',kz:'哈萨克斯坦',lb:'黎巴嫩',
  lk:'斯里兰卡',lt:'立陶宛',lv:'拉脱维亚',ly:'利比亚',ma:'摩洛哥',mk:'北马其顿',mn:'蒙古',mu:'毛里求斯',mz:'莫桑比克',np:'尼泊尔',om:'阿曼',
  pe:'秘鲁',pr:'波多黎各',py:'巴拉圭',qa:'卡塔尔',ro:'罗马尼亚',rs:'塞尔维亚',sd:'苏丹',si:'斯洛文尼亚',sk:'斯洛伐克',so:'索马里',
  st:'圣多美和普林西比',sv:'萨尔瓦多',tj:'塔吉克斯坦',tn:'突尼斯',tz:'坦桑尼亚',ua:'乌克兰',ug:'乌干达',uy:'乌拉圭',uz:'乌兹别克斯坦',
  ve:'委内瑞拉',vg:'英属维尔京群岛',zw:'津巴布韦'
};
let dnEN = null; try { dnEN = new Intl.DisplayNames(['en'], {type:'region'}); } catch(e){}

// A record whose code compute.py has no label for carries the bare upper-case code; English asks Intl for a name.
const enCountry = (cc, name) => {
  const code = String(cc).toUpperCase();
  if(name === code){ try { const n = dnEN && dnEN.of(code); if(n && n !== code) return n; } catch(e){} }
  return name;
};
const countryIn = (lang, cc, name) => lang === 'en' ? enCountry(cc, name) : (COUNTRY_ZH[cc] || String(cc).toUpperCase());
const fieldIn = (lang, f) => lang === 'en' ? f : (FIELD_ZH[f] || f);
const caveatIn = (lang, c) => lang === 'en' ? ((CAVEAT_EN.find(([p]) => c.startsWith(p)) || [,c])[1]) : c;
const wording = {
en: {
  // the caution every comparison between origins carries
  caution:'Only relative levels and direction compare: sample frames differ by origin. Do not compare absolute percentages. Academic affiliations, not residency or visa statistics.',
  notHere:'Not visa or immigration statistics and not advice. The sample frame excludes anyone who left before publishing at home; "stayed" means the last known affiliation, not residency. Institutions are parsed from affiliation strings and some mismatches remain; field labels are coarse. Absolute values drift with sampling choices.',
  noForecast:'These records describe <b>where sampled researchers last worked</b>. They do not predict where you will end up.',
  strata:{short:'2–3 yrs (mostly visiting)',long:'≥4 yrs (default)',long6:'≥6 yrs',all:'Any length'},
  out:{stay:'Stayed',dual:'Both countries',ret:'Returned',onward:'Onward'},
  legend:{stay:'Stayed (final affiliation only in destination)',dual:'Both countries (origin and destination)',ret:'Returned (only origin)',onward:'Onward (third country)'},
},
zh: {
  caution:'只比较相对高低与方向：各来源国的样本框不同，不比较绝对百分比。学术署名是代理指标，不是居留或签证统计。',
  notHere:'不是签证或移民统计，也不构成建议。样本框不含本科即出国、在国内没发过论文的人；「留下」指最后已知任职机构，不等于居留身份。机构从署名字符串解析，仍有错配；学科标签很粗。绝对值随口径漂移。',
  noForecast:'这里记录的是<b>样本中研究者最后在哪里任职</b>，不能预测你个人的去向。',
  strata:{short:'2–3 年（多为访问）',long:'≥4 年（默认）',long6:'≥6 年',all:'不限'},
  out:{stay:'留下',dual:'两国任职',ret:'回流',onward:'转道'},
  legend:{stay:'留下（末位只在目的国）',dual:'两国任职（来源国和目的国）',ret:'回流（末位只在来源国）',onward:'转道（去了第三国）'},
},
};

// A rate as the page shows it. Every rate the reader sees goes through this.
const percent = v => v==null ? '—' : (v*100).toFixed(1)+'%';
// A length of stay in words, from the bounds in a data file's meta.strata (its open end is stored as 99).
const stayIn = (lang, {min, max}) => max >= 99
  ? (lang === 'en' ? `${min} or more years` : `${min} 年以上`)
  : (lang === 'en' ? `${min}–${max} years` : `${min}–${max} 年`);

globalThis.AtlasShared = {FIELD_ZH, FIELD_FROM_ZH, COUNTRY_ZH, countryIn, fieldIn, caveatIn, percent, stayIn, wording};
})();
