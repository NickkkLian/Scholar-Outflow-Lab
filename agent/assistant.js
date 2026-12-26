// The assistant on this page: the organiser's engine (runtime/, unchanged) with our own way out.
//
// The runtime's ready-made panel (mountApp) writes the model's text to the page while it arrives. Here nothing listens
// to that text. The engine runs the turn, and only its finished text goes through Conversation.answer(), the one way
// to the reader. The text kept for the next turn is the guarded one too, so a made-up figure cannot come back as
// "what was said before".
import { Engine } from '../runtime/engine.js';
import { TraceBus } from '../runtime/trace.js';
import { getSelectedByokProfile, loadTabByokSetup } from '../runtime/byok.js';
import { conversation } from './site-actions.js';

const BASE = new URL('..', import.meta.url).href.replace(/\/$/, '');

export class Assistant {
  // onStep(kind, name): "reading" (the atlas) or "asking" (another site, by name). onConsent(info): "allow" or "decline".
  constructor({ onStep, onConsent }) { this.onStep = onStep; this.onConsent = onConsent; }

  // Loads the network with the visitor's key, if there is one. Again after the key changed.
  async start() {
    const trace = new TraceBus(), setup = loadTabByokSetup(getSelectedByokProfile());
    const engine = new Engine({ originUrl: BASE, trace, sandboxWorkerUrl: `${BASE}/runtime/sandbox-worker.js`, byokKey: setup.key, routerOverride: setup.router, modelOverride: setup.model });
    await engine.loadTop();
    engine.onConsent = this.onConsent;
    engine.onActionConfirm = async () => false;   // no action of this site changes anything, so there is nothing to confirm
    trace.addEventListener('event', ({ detail }) => this.follow(detail));
    this.engine = engine;
    this.hasKey = !!setup.key || engine.publisherFundedLLM === true;
  }

  follow(event) {
    if (event.kind === 'remote_call' && event.phase === 'start') {
      this.onStep('asking', event.brand);
      this.partners.push({ span: event.id, name: event.brand || event.peerOrigin, url: new URL('.', event.fetchedUrls.manifest).href, origin: event.peerOrigin, text: '' });
    } else if (event.kind === 'agent_result' && event.phase === 'note') {
      const partner = this.partners.findLast((p) => p.origin === event.origin);
      if (partner) partner.text = String(event.text || '').trim();   // the partner's front agent speaks last
    } else if (event.kind === 'tool' && event.phase === 'start') this.onStep('reading');
  }

  async ask(question) {
    conversation.ledger.beginTurn();
    this.partners = [];
    const { text } = await this.engine.runTurn(question);
    const answer = await conversation.answer(question, text, this.partners);
    const last = this.engine.history.at(-1);
    if (last?.role === 'assistant') last.content = answer.kept || 'The page showed the figures that were read.';
    return answer;
  }

  forget() { conversation.forget(); this.engine.resetHistory(); }
}
