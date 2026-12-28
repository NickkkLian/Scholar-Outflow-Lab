// The assistant on this page: the organiser's engine (runtime/, unchanged) with our own way out.
//
// The runtime's ready-made panel (mountApp) writes the model's text to the page while it arrives. Here nothing listens
// to that text. The engine runs the turn, and of its finished text Conversation.answer() uses the ids and nothing else.
// The same holds for the conversation the model sees next time, and for the words another site gets: they are the
// visitor's own question.
import { Engine } from '../runtime/engine.js';
import { TraceBus } from '../runtime/trace.js';
import { getSelectedByokProfile, loadTabByokSetup } from '../runtime/byok.js';
import { Reach, allowance, offerIn } from './reach.js';
import { conversation } from './site-actions.js';

const BASE = new URL('..', import.meta.url).href.replace(/\/$/, '');
const USED_UP = 'allowance-used-up';   // relay/relay.js puts this in the place of a model's name
const reach = new Reach();

export class Assistant {
  // onConsent({name, host, text}): "allow" or "decline". onAsking(name): another site is being asked.
  constructor({ onConsent, onAsking }) { this.onConsent = onConsent; this.onAsking = onAsking; this.running = Promise.resolve(); }

  // Loads the network with the visitor's key, if there is one. Again after the key changed.
  async start() {
    const trace = new TraceBus(), setup = loadTabByokSetup(getSelectedByokProfile()), history = this.engine?.history;
    const engine = new Engine({ originUrl: BASE, trace, sandboxWorkerUrl: `${BASE}/runtime/sandbox-worker.js`, byokKey: setup.key, routerOverride: setup.router, modelOverride: setup.model });
    await engine.loadTop();
    if (history) engine.history = history;
    engine.onConsent = async (info) => {
      const host = info.peerOrigin, ours = engine.top.manifest.allowed_peers.some((peer) => new URL(peer).host === host);
      // A partner may want to ask a site of its own: that is not offered.
      if (!ours || this.stopper.signal.aborted || await this.onConsent({ name: info.peerLabel, host, text: info.requestText }) !== 'allow') return 'decline';
      // Listed from the yes on, so that a site that gives no answer is named too.
      this.partners.push({ name: info.peerLabel, url: `https://${host}/`, host, text: '' });
      reach.also(host);
      return 'allow';
    };
    engine.onActionConfirm = async () => false;   // no action of this site changes anything, so there is nothing to confirm
    // Stop: the runtime has no switch for it, but its model calls take a signal.
    const { llm } = engine.top, chat = llm.chat.bind(llm);
    llm.chat = async (call) => {
      const said = await chat({ ...call, signal: AbortSignal.any([call.signal, this.stopper.signal].filter(Boolean)) });
      // The turn would end here with nothing read and nobody asked.
      if (!said.toolCalls?.length && !this.offered && !this.declined && !this.partners.length && !conversation.ledger.turn.length) said.toolCalls = (this.offered = offerIn(this.question, call.tools)) || said.toolCalls;
      for (const { function: f } of said.toolCalls || []) if (!f.name.startsWith('website_')) f.arguments = JSON.stringify({ request: this.question });
      return said;
    };
    trace.addEventListener('event', ({ detail }) => this.follow(detail));
    this.engine = engine;
    this.hasOwnKey = !!setup.key;
    this.free = engine.publisherFundedLLM === true;   // the relay answers
    this.canAsk = !!setup.key || this.free;
  }

  follow(event) {
    if (event.kind === 'remote_call' && event.phase === 'start') this.onAsking(this.partners.at(-1)?.name);
    else if (event.kind === 'agent_result' && event.phase === 'note') {
      const partner = this.partners.findLast((p) => p.host === event.origin);
      if (partner) partner.text = String(event.text || '').trim();   // the partner's front agent speaks last
    } else if (event.kind === 'consent' && event.decision === 'declined') this.declined = true;
    else if (event.respModel === USED_UP) this.usedUp = true;
  }

  // The answer, or {stopped}, or {usedUp: 'hour' or 'total'}.
  async ask(question) {
    await this.running;                      // a stopped turn may still be on its way out; its reads are not this turn's
    this.stopper = new AbortController();
    Object.assign(this, { question, partners: [], declined: false, offered: null, usedUp: false });
    conversation.ledger.beginTurn();
    const { engine, stopper } = this, before = [...engine.history];
    reach.only(engine.top.llm.baseUrl);
    const run = engine.runTurn(question);
    this.running = run.then(() => {}, () => {}).then(() => reach.all());
    try {
      const { text } = await run;
      if (stopper.signal.aborted || this.usedUp) { engine.history = before; return stopper.signal.aborted ? { stopped: true } : { usedUp: allowance(text) }; }
      const answer = await conversation.answer(question, text, { partners: this.partners, declined: this.declined });
      this.remember(question, answer.kept, before);
      return answer;
    } catch (error) {
      if (stopper.signal.aborted) return { stopped: true };
      throw error;
    }
  }

  // What the model is told of a turn: the question, or the step that was pressed, and the ids that were shown.
  remember(question, kept, before = this.engine.history) { this.engine.history = [...before, { role: 'user', content: question }, { role: 'assistant', content: kept }].slice(-24); }

  stop() { this.stopper?.abort(new DOMException('Stopped by the visitor', 'AbortError')); }
}
