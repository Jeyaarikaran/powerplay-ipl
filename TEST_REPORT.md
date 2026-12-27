# Release checks

- Node 24.24.0. TypeScript strict checks and Vite production build passed. Clean runtime-only npm install and local health endpoint passed.
- Eight automated engine tests passed. Coverage includes duplicate nicknames, takeover, snapshot filtering, purse reserve, squad and overseas limits, pass, single and contested claims, swaps, cash, hybrid counters, expiry and invalidated ownership. Two simulated 255-lot runs reached rankings, including an all-unsold main round.
- Ten Socket.IO clients were connected across two Node processes on a shared Redis server. Simultaneous bids referencing the same revision accepted one winner. Tested bad action, incorrect rejoin key, bot takeover, original key reclaim and sale.
- Chromium desktop test covered signup, franchise selection, 3D load, Lite view at 390 px width, leave and rejoin. A separate two-browser test with a seeded final market exercised the five-second claim, ten-second duel, sale, offer, counter, acceptance, final results, all three downloads and return home.
- The 3D software-rendered browser sample on an earlier framing measured 56 renderer draw calls and about 5 FPS. The guard switched to Lite under sustained load. Wide-camera framing was adjusted and checked visually. This is not a full GPU pass count, a 60 FPS result or an all-scene performance certification. The preview screenshots are from browser test rooms, which are no longer live.
- Windows launcher, Docker Compose, real phones, synchronized audio output, peak load, long-term GPU memory behavior, complete live 255-lot human play and internet deployment have not been independently verified.

## Reproduction

Run npm ci --ignore-scripts, npm run build and npm test. Start a local server. On Linux with headless Chromium support run npm run e2e. This produces local screenshots in artifacts. To validate overlapping Socket.IO bids run node tools/multiplayer.mjs against the default local server, or set URL to two comma-separated local addresses backed by the same isolated Redis server.

For the staged market test set REDIS_URL for the server and TEST_REDIS_URL for the test process to the same dedicated local Redis instance. Run node --import tsx tools/flows.mjs. It inserts a new randomized test fixture and drives two browser clients. Only use a disposable test database. The application exposes no game-state seeding endpoint.
