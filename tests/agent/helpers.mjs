// Runs one turn the way the page does, with a scripted model: the reads, then the text it "wrote".
import fs from 'node:fs';
import { Conversation, asText, langOf } from '../../agent/conversation.js';

const json = (name) => JSON.parse(fs.readFileSync(new URL(`../../data/${name}.json`, import.meta.url), 'utf8'));
export const source = { load: async (cc) => json(`data-${cc}`), origins: async () => json('origins').origins };

export async function turn(question, reads, text, { conversation = new Conversation(source), partners = [] } = {}) {
  conversation.ledger.beginTurn(langOf(question));
  const views = [];
  for (const [action, args] of reads) views.push(await conversation.read(action, args));
  const written = typeof text === 'function' ? text(views) : text, answer = await conversation.answer(question, written, partners);
  // What the model wrote and the reader sees: the figures come from code, so they are left out here.
  const prose = answer.blocks.map((b) => b.parts.map((p) => p.held ? '' : p.text ?? '[figure]').join('').replace(/ {2,}/g, ' ').trim()).filter(Boolean).join('\n');
  return { answer, views, prose, text: asText(answer), written, conversation };
}
