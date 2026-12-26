// The assistant on this page: the organiser's engine (runtime/, unchanged) with our own way out.
//
// The runtime's ready-made panel (mountApp) writes the model's text to the page while it arrives. Here nothing listens
// to that text. The engine runs the turn, and only its finished text goes through Conversation.answer(), the one way
// to the reader. The text kept for the next turn is the guarded one too, so a made-up figure cannot come back as
// "what was said before".
import { Engine } from '../runtime/engine.js';
import { TraceBus } from '../runtime/trace.js';
import { getSelectedByokProfile, loadTabByokSetup } from '../runtime/byok.js';
import { langOf } from './conversation.js';
import { conversation } from './site-actions.js';

const BASE = new URL('..', import.meta.url).href.replace(/\/$/, '');
const USED_UP = 'allowance-used-up';   // relay/relay.js puts this in the place of a model's name

export class Assistant {
  // onConsent(info): "allow" or "decline". onAsking(name): another site is being asked.
  constructor({ onConsent, onAsking }) { this.onConsent = onConsent; this.onAsking = onAsking; this.running = Promise.resolve(); }

  // Loads the network with the visitor's key, if there is one. Again after the key changed.
  async start() {
    const trace = new TraceBus(), setup = loadTabByokSetup(getSelectedByokProfile()), history = this.engine?.history;
    const engine = new Engine({ originUrl: BASE, trace, sandboxWorkerUrl: `${BASE}/runtime/sandbox-worker.js`, byokKey: setup.key, routerOverride: setup.router, modelOverride: setup.model });
    await engine.loadTop();
    if (history) engine.history = history;
    engine.onConsent = async (info) => {
      const decision = this.stopper.signal.aborted ? 'decline' : await this.onConsent(info);
      // Listed from the yes on, so that a site that gives no answer is named too.
      if (decision === 'allow') this.partners.push({ name: info.peerLabel, url: `https://${info.peerOrigin}/`, host: info.peerOrigin, text: '' });
      return decision;
    };
    engine.onActionConfirm = async () => false;   // no action of this site changes anything, so there is nothing to confirm
    // Stop: the runtime has no switch for it, but its model calls take a signal.
    const { llm } = engine.top, chat = llm.chat.bind(llm);
    llm.chat = (call) => chat({ ...call, signal: AbortSignal.any([call.signal, this.stopper.signal].filter(Boolean)) });
    trace.addEventListener('event', ({ detail }) => this.follow(detail));
    this.engine = engine;
    this.hasOwnKey = !!setup.key;
    this.canAsk = !!setup.key || engine.publisherFundedLLM === true;
  }

  follow(event) {
    if (event.kind === 'remote_call' && event.phase === 'start') this.onAsking(event.brand || event.peerOrigin);
    else if (event.kind === 'agent_result' && event.phase === 'note') {
      const partner = this.partners.findLast((p) => p.host === event.origin);
      if (partner) partner.text = String(event.text || '').trim();   // the partner's front agent speaks last
    } else if (event.kind === 'consent' && event.decision === 'declined') this.declined = true;
    else if (event.respModel === USED_UP) this.usedUp = true;
  }

  // The answer, or {stopped}, or {usedUp}.
  async ask(question) {
    await this.running;                      // a stopped turn may still be on its way out; its reads are not this turn's
    this.stopper = new AbortController();
    Object.assign(this, { partners: [], declined: false, usedUp: false });
    conversation.ledger.beginTurn(langOf(question));
    const { engine, stopper } = this, before = [...engine.history], run = engine.runTurn(question);
    this.running = run.then(() => {}, () => {});
    try {
      const { text } = await run;
      if (stopper.signal.aborted || this.usedUp) { engine.history = before; return stopper.signal.aborted ? { stopped: true } : { usedUp: true }; }
      const answer = await conversation.answer(question, text, this.partners, this.declined);
      const last = engine.history.at(-1);
      if (last?.role === 'assistant') last.content = answer.kept || 'The page showed the figures that were read.';
      return answer;
    } catch (error) {
      if (stopper.signal.aborted) return { stopped: true };
      throw error;
    }
  }

  stop() { this.stopper?.abort(new DOMException('Stopped by the visitor', 'AbortError')); }
}
