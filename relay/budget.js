// The money. One instance for the whole relay, so every call passes through one place.
//
// What can go wrong, and what stops it (each line has a test in relay.test.mjs):
// 1. Many calls at once each see money left and together pass the limit: each takes its worst case first, one after another.
// 2. A call costs more than was taken: the worst case is computed from the bytes sent and the longest answer allowed.
// 3. The model service fails, or does not say what the call cost: the worst case stays spent. Too much counted, never too little.
// 4. The relay stops between the call and the bill: the worst case was written to storage before the call.
// 5. A relay that comes back, or a new release, starts from zero: the sum is read from storage. Nothing here resets it.
// 6. One visitor uses it all in a rush: a number of calls per hour. The address is held in memory only, never written;
//    Cloudflare clears the memory after ten quiet seconds, and the count with it. Line 5 does not depend on that.
//
// Not handled: a script can claim to come from an allowed site. It then gets what a visitor gets, inside the same limits.

export const NANO = 1e9; // money in whole billionths of a dollar, so that sums are exact
export const TOTAL = 10 * NANO;
export const CALLS_PER_HOUR = 60; // one question takes two to four calls
const HOUR = 3600_000;

export class Budget {
  constructor(storage, { total = TOTAL, calls = CALLS_PER_HOUR, now = Date.now } = {}) {
    Object.assign(this, { storage, total, calls, now, visits: new Map(), queue: Promise.resolve() });
  }

  // One change at a time: the next one starts when this one is in storage.
  #alone(change) {
    const result = this.queue.then(change);
    this.queue = result.catch(() => {});
    return result;
  }

  take(visitor, worstCase) {
    return this.#alone(async () => {
      const now = this.now();
      for (const [who, visit] of this.visits) if (visit.until <= now) this.visits.delete(who);
      const visit = this.visits.get(visitor) || { count: 0, until: now + HOUR };
      if (visit.count >= this.calls) return 'visitor';
      const spent = (await this.storage.get('spent')) || 0;
      if (spent + worstCase > this.total) return 'total';
      await this.storage.put('spent', spent + worstCase);
      this.visits.set(visitor, { ...visit, count: visit.count + 1 });
      return 'ok';
    });
  }

  settle(worstCase, cost) {
    return this.#alone(async () => this.storage.put('spent', (await this.storage.get('spent')) - worstCase + cost));
  }
}
