// Registers the read actions with the agent runtime for this page (agent-manifest.json, "actions.module").
import { ACTIONS } from './actions.js';
import { Conversation } from './conversation.js';

const { Atlas } = globalThis;
// The page's one conversation. assistant.js uses the same one: the ids a tool hands out are the ids an answer may name.
export const conversation = new Conversation({ load: Atlas.loadData, origins: Atlas.origins });

export function registerActions(actions) {
  for (const action of ACTIONS) actions.register({ ...action, execute: (args) => conversation.read(action.name, args) });
}
