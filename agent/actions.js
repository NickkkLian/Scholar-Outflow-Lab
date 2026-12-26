// The five read actions as tools: name, description and input. The page (site-actions.js) and the bridge for other
// sites (bridge/bridge-actions.js) register the same definitions, so they cannot drift apart.
import { OUTCOMES, STAYS } from './readings.js';
import '../atlas-shared.js';
const { wording } = globalThis.AtlasShared;

const text = (description, maxLength = 80) => ({ type: 'string', minLength: 1, maxLength, description });
const list = (description) => ({ type: 'array', maxItems: 13, items: { type: 'string', minLength: 1, maxLength: 80 }, description });
const stay = { type: 'string', enum: STAYS, description: 'How long the researchers stayed abroad: long = 4 or more years (the default, for a PhD or a long post), long6 = 6 or more, short = 2 to 3 (visits, short postdocs), all = any length.' };
const outcome = { type: 'string', enum: OUTCOMES, description: `Where they were last affiliated. ${OUTCOMES.map((o) => `${o}: ${wording.en.legend[o]}`).join('; ')}. Default stay.` };
const origin = text('The country where the researchers started publishing: a name or a two-letter code, as the visitor gave it, also when it may not be covered.');

export const ACTIONS = [
  {
    name: 'compare_destinations', input: { origin, destinations: list('Destination countries the visitor named. Leave out to get the destinations with the highest rates.'), stay, outcome }, required: ['origin'],
    description: 'For researchers from one starting country: how many of those who went to each destination country were last affiliated there. Use it for "I am from X, where do people stay" and to compare destination countries.',
  },
  {
    name: 'compare_origins', input: { destination: text('The destination country.'), origins: list('Starting countries the visitor named. Leave out for all of them.'), stay, outcome }, required: ['destination'],
    description: 'For one destination country: how many researchers from each starting country were last affiliated there. Use it to compare starting countries.',
  },
  {
    name: 'look_up_institution', input: { origin, name: text('The institution, in full if possible.', 160), stay }, required: ['origin', 'name'],
    description: 'One university or research institute, for researchers from one starting country: all four outcomes, its ranking group and place, and its largest fields.',
  },
  {
    name: 'rank_institutions', input: { origin, country: text('Only institutions in this country.'), field: text('Only this field, such as Medicine or Engineering.'), kind: { type: 'string', enum: ['edu', 'inst'], description: 'edu = universities, inst = research institutes. Leave out for both.' }, stay }, required: ['origin'],
    description: 'The institutions where researchers from one starting country were most often last affiliated, ordered by the cautious end of the range, within a country and a field if given.',
  },
  {
    name: 'about_the_data', input: { origin: text('A starting country, for its own sample size.') }, required: [],
    description: 'What the atlas covers and how its terms are defined: starting countries, lengths of stay, outcomes, minimum samples, how old the data is, and its limits.',
  },
].map(({ name, description, input, required }) => ({
  name, description: `${description} Reads only.`, effect: 'read', inputSchema: { type: 'object', additionalProperties: false, properties: input, required },
}));
