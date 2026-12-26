// The Cloudflare side: one Durable Object holds the sum, the Worker does the rest.
import { DurableObject } from 'cloudflare:workers';
import { Budget } from './budget.js';
import { relay } from './relay.js';

export class Ledger extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.budget = new Budget(ctx.storage); }
  take(visitor, worstCase) { return this.budget.take(visitor, worstCase); }
  settle(worstCase, cost) { return this.budget.settle(worstCase, cost); }
}

export default {
  fetch(request, env, ctx) {
    return relay(request, { origins: env.ORIGINS.split(' '), key: env.ANTHROPIC_API_KEY, budget: env.LEDGER.getByName('all'), wait: (work) => ctx.waitUntil(work) });
  },
};
