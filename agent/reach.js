// While a question runs, the page reaches this site, the relay or the visitor's own model service, and the sites the
// visitor said yes to, and no other. The runtime runs a partner's published network in the visitor's browser; without this, that network's
// file could name an address on a third site and the page would fetch it.
// What the relay says when it did not ask the model: is this visitor's hour used up, or the sum for all visitors?
export const allowance = (said) => /this hour|这一小时/.test(said) ? 'hour' : 'total';

// Open positions are the other site's subject. Now and then, mostly late in a conversation, the model answers such a question
// without asking that site; then the page itself offers it, once. The visitor still decides before anything is sent.
const OPENINGS = /\b(?:positions?|vacanc(?:y|ies)|openings?|studentships?|scholarships?|fellowships?|funding)\b|\b(?:open|current|ph\.?d\.?|postdoc(?:toral)?|doctoral) calls?\b|招生|招聘|名额|职位|岗位|奖学金/i;
export const offerIn = (question, tools = []) => {
  const other = OPENINGS.test(question) && tools.find(({ function: f }) => !f.name.startsWith('website_'));
  return other ? [{ id: 'offer', type: 'function', function: { name: other.function.name, arguments: '{}' } }] : null;
};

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
