// Runs one turn the way the page does, with a scripted model: the reads, then the text it "wrote".
import fs from 'node:fs';
import { Conversation, asText } from '../../agent/conversation.js';

const kept = new Map(), json = (name) => { if (!kept.has(name)) kept.set(name, JSON.parse(fs.readFileSync(new URL(`../../data/${name}.json`, import.meta.url), 'utf8'))); return kept.get(name); };
export const source = { load: async (cc) => json(`data-${cc}`), origins: async () => json('origins').origins };

export async function turn(question, reads, text, { conversation = new Conversation(source), ...options } = {}) {
  conversation.ledger.beginTurn();
  const views = [];
  for (const [action, args] of reads) views.push(await conversation.read(action, args));
  const answer = await conversation.answer(question, typeof text === 'function' ? text(views) : text, options);
  return { answer, views, text: asText(answer), conversation };
}
