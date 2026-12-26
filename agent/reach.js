// While a question runs, the page reaches this site, the relay or the visitor's own model service, and the sites the
// visitor said yes to, and no other. The runtime runs a partner's published network in the visitor's browser; without this, that network's
// file could name an address on a third site and the page would fetch it.
// What the relay says when it did not ask the model: is this visitor's hour used up, or the sum for all visitors?
export const allowance = (said) => /this hour|这一小时/.test(said) ? 'hour' : 'total';

export class Reach {
  constructor(scope = globalThis, here = scope.location?.href) {
    const fetch = scope.fetch.bind(scope);
    this.here = here; this.hosts = null;
    scope.fetch = (to, options) => this.allows(to) ? fetch(to, options) : Promise.reject(new TypeError(`${this.#host(to)} was not asked for.`));
  }

  #host(to) { return new URL(String(to?.url ?? to), this.here).host; }
  allows(to) { return !this.hosts || !this.#host(to) || this.hosts.has(this.#host(to)); }   // no host: data and blobs of this page

  only(...addresses) { this.hosts = new Set([this.here, ...addresses].map((a) => new URL(a, this.here).host)); }
  also(host) { this.hosts?.add(host); }
  all() { this.hosts = null; }
}
