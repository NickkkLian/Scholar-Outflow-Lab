# The relay

Lets a visitor ask without a key of their own. It is a small Cloudflare Worker that passes a question to Claude Haiku 5.5
and the answer back. **It is not deployed.** Until it is, the assistant works with the visitor's own key only.

What it holds to, each with a test in `relay.test.mjs` (`node --test relay/relay.test.mjs`):

- All calls together cost at most 10 US dollars, for good. The most a call can cost is taken from the sum before the call,
  and replaced by the real cost after it. When the sum is reached, the answer is a sentence that asks for an own key.
- One visitor has 60 calls an hour; a question takes two to four. This count is only in memory: when the relay restarts,
  the hour starts again. The sum above does not.
- It serves the sites in `ORIGINS`, one model, and answers of limited length. The page cannot change that.
- No question, answer or address is stored or logged. The only thing in storage is the sum.

A script can pretend to come from the site. It then gets what a visitor gets, inside the same limits.

To put it online (needs a Cloudflare account and a Claude API key):

1. In the Claude Console, make a workspace with its own key and a spend limit. That is a second limit outside this code.
2. In this folder: `npx wrangler secret put ANTHROPIC_API_KEY`, then `npx wrangler deploy`.
3. In `agent-manifest.json`, set `llm_router.base_url` to `https://<the worker's address>/v1` and add
   `"publisher_funded": true`. Leave `byok_router` as it is: an own key never goes to the relay.
4. Run `build_network.mjs` again as described in the README of the site, and the organiser's check on the live page.
