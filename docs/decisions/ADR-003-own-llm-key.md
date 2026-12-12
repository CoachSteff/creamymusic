# ADR-003: The user brings their own LLM key, kept on the device

- Status: accepted, 12 December 2026. Recorded from the research recommendation of 12 Dec 2026, which the
  backlog adopted (B-030, B-031). Steff has not made a separate, explicit choice between the options below.
- Backlog: B-007 (this record), B-030 (key settings), B-031 (local models), B-026 (provider adapters)

## Context

Cream's agents call a language model. The app runs in three places: the hosted web app at
creamymusic.coachsteff.live (Steff, 12 Dec 2026), the Electron desktop app (ADR-002) and copies that
others host themselves.

1. **A key in client code is public.** Anything shipped to a browser can be read by its user. OpenAI's own
   guidance is "Never deploy your key in client-side environments like browsers or mobile apps" [1].
2. **The desktop has an OS-backed store.** Electron's `safeStorage` encrypts strings with the operating
   system's cryptography, which on macOS means the Keychain [2]. On Linux without a secret store it falls
   back to a hardcoded plaintext password, detectable when `getSelectedStorageBackend()` returns
   `basic_text` [2]. The synchronous API is deprecated and will be removed in Electron 46; the asynchronous
   one replaces it [2].
3. **Local models are reachable but gated.** LM Studio's server has CORS disabled unless it is started with
   `--cors` [3]. From Chrome 142, a site that connects to the user's local network gets a Local Network
   Access permission prompt [4].

## Considered options

1. **A shared key, held by Cream, in the client.** Rejected: the key would be readable by anyone [1], and
   Steff would pay for every user's calls.
2. **A shared key behind a hosted proxy.** Keeps the key off the client, but makes the hosted edition a paid
   service with its own abuse controls. An optional proxy for the hosted app is mentioned in the research
   brief; whether to build one is open and not decided here.
3. **The user's own key, stored on the device.** Each user pays their own provider, and the key never
   leaves the device except in requests to that provider. Local models (LM Studio, Ollama) need no key.

## Decision

The user brings their own key and it stays on their device. There is never a shared key in the client.

- On desktop the key is encrypted with Electron `safeStorage`, using the asynchronous API, and LLM calls are
  made from the main process (B-012).
- On the web the key is stored locally in the browser, with a "forget key" button (B-030).
- A key is sent only to the host of the provider the user chose (B-030).

## Consequences

- **No running cost for Steff** for model calls in the hosted app, unless a proxy is added later.
- **Web storage is weaker than the Keychain.** Browser storage is separated per origin, so a key stored
  there is open to any script running on Cream's own origin [5]. Therefore the hosted app keeps third-party scripts out and the "forget key"
  button visible.
- **Linux desktop may store the key weakly.** When `safeStorage` reports `basic_text` [2], the app warns
  the user instead of pretending the key is protected.
- **Local models need setup.** The settings screen explains LM Studio's `--cors` flag [3] and Chrome's Local
  Network Access prompt [4] (B-031). On desktop the main process calls the local model with Node.js, which
  is not a web page request; that it avoids both CORS and the prompt is an inference to confirm in B-031.
- **The macOS app should be code signed** for `safeStorage` to behave consistently [2] (B-005).

## Sources

Retrieved 12 December 2026.

1. https://help.openai.com/en/articles/5112595-best-practices-for-api-key-safety
2. https://www.electronjs.org/docs/latest/api/safe-storage
3. https://lmstudio.ai/docs/cli/serve/server-start
4. https://developer.chrome.com/blog/local-network-access
5. https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Same-origin_policy
