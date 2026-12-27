# Powerplay 27

A multiplayer cricket auction with React, TypeScript, Tailwind, React Three Fiber, Three.js, Socket.IO, Node.js and optional Redis. The ZIP includes the compiled browser client in dist and the editable source. The Node server serves both the client and the WebSocket endpoint. A static host alone cannot run the game.

## Start on Windows
Install Node.js 24 with npm. Extract the entire archive into a writable folder. Double-click Start_Windows.bat and leave the terminal open. The first launch installs the locked runtime dependencies from npm, so allow an internet connection. The launcher binds to this computer only. If the browser does not open, visit http://127.0.0.1:3000.

## Start from a terminal
Use Node 24. For the bundled build run the following from the project folder.

    npm ci --omit=dev --ignore-scripts
    npm start

For development use the full install. Rebuild after changing client or shared code.

    npm ci --ignore-scripts
    npm run build
    npm test
    npm start

Open http://127.0.0.1:3000. The default local server holds rooms in memory. Restarting it removes these rooms. For persistence, configure REDIS_URL before running npm start. There is no paid API or Blender dependency.

## Play with friends
For a trusted private Wi-Fi network, stop the launcher first. On the Windows host, open PowerShell in the extracted directory after installing the dependencies.

    $env:HOST = "0.0.0.0"
    npm start

Find the PC's private IPv4 with ipconfig. Open http://YOUR-PC-IP:3000 on the host before creating the room, so the invite uses the correct address. Allow the app on the private network if required. Use the same address throughout the game. Share the room link using the copy button. Where clipboard access is unavailable, copy the link from the prompt. Guest networks may block peer connections. LAN HTTP is for trusted local demonstrations only. Keep port 3000 off the public internet.

1. Choose a 2–20 character manager name. The server normalizes case, spacing and some substitutions, blocks a small profanity list and reserves bot identities. Use unique names.
2. Create a room, choose a team, then invite up to nine managers. Other participants join using the link or the case-sensitive 16-character code. Use separate browser profiles for multiple managers on the same computer.
3. The host starts after all connected managers choose teams. Missing teams become bots at kickoff. The host moves to another connected manager if needed.
4. Use Bid or Pass. Pass is final for that player. The server opens each lot after a 2.6s reveal. Every main bid restarts the 10s countdown. A stale action is rejected so it cannot accidentally buy at a higher price.
5. The first bid is the base price. Increments are ₹10 lakh. Values are integer lakh internally. Each franchise starts at ₹120 Cr with an empty squad. This is a fresh draft of all 255 rows of the supplied CSV, including the formerly retained players. It is a simulation. The input has no retention fees.
6. Teams need 18–25 players with at most eight overseas. Each bid must leave at least ₹30 lakh per remaining mandatory slot. A conservative feasibility check also tries to assign the available pool at base prices across all teams. This can reject a bid near capacity even if the displayed individual limit is higher. The check is a greedy safeguard, not a proof that every rejected combination is impossible.
7. Every 50 lots, an accelerated market opens for 45s followed by a 60s trade break. The final market and final trade window each last 120s. The host can close an idle market or trade window early. The main auction has 255 lots and can take several hours. Allow time for the full game.
8. Unsold lists can be filtered throughout. In a market one claim window is active per room so managers can focus on the same player. Buy at Base Price opens a five-second window. A lone claimant pays base. With multiple claimants the first holds the base bid and only claimants can raise in a fixed ten-second duel. An active claim finishes even if the market clock expires. At final market close the server fills missing mandatory slots at exact base prices from the unsold pool. Remaining players stay unassigned.
9. In Trades select a franchise and check outgoing and incoming players. Positive cash is money you pay in crore. Negative cash requests money from the other side. Both squads must remain legal including the 18-player minimum. A one-way player transfer requires payment to the seller. Counter-offers replace the original. Expiry is 45 seconds or window close, whichever comes first. A completed deal voids pending offers involving either team. Both sides of a deal are rechecked before committing.
10. Power equals 25% top four batters/keepers, 25% top four bowlers, 15% top two all-rounders, 25% top 18 average and 10% spending efficiency. Missing positions count as zero. Efficiency is the top-18 average times 95 divided by net spend in crore, capped at 100 with a ₹1 Cr denominator floor. Scores tie-break on cash left and team code. JSON and CSV contain the squads. The image is a shareable rankings card.

## Leave and rejoin
Leaving the lobby releases the seat. In a running room the bot takes over on explicit leave, or when a dropped connection is detected. The original nickname stays with the seat. Use the same site, browser profile and room code to reclaim it. A separate random secret in browser storage authenticates that seat. It is not in the invite link. Clearing storage or switching devices loses access. There is no password recovery. A second tab with the same key replaces the first. The final screen provides an exit button.

## Visuals
High 3D loads original Meshopt-compressed GLBs, procedural studio HDR and role artwork. Team badges are custom monograms. Shared art depicts cricket roles rather than individual players. The gavel impact uses a brief synthesized sound. Sound requires a browser gesture. Lite is the default below 680 CSS pixels. Toggle modes using the top bar. The 3D guard adjusts pixel ratio up to 2 and falls back when persistent low performance is detected. The canvas data-fps and data-calls attributes show sampled renderer statistics. Rendering performance depends on GPU, display and browser.

## Architecture
- src/main.tsx contains room entry, lobby, auction, pool, proposals, charts of scores and downloads.
- src/Hall.tsx contains the camera, instancing, HDR lighting, materials, resource cleanup and adaptive rendering.
- shared/game.ts contains Zod wire schemas, event interfaces, purse helpers and scoring. shared/players.json is the normalized pool.
- server/engine.ts implements deterministic state transitions apart from draw order and bot selection. server/index.ts authenticates seats and serializes actions. Each mutation works on a private clone. Redis compare-and-set, expiry and publication are a single Lua operation. The server owns prices, timers and identity. Public snapshots omit private keys, future draw order and other teams' pending proposals.
- tools/assets.mjs generates the local models and studio probe. Run npm run assets to regenerate, then rebuild. Keep public/OFL.txt with the Barlow Condensed font. THIRD_PARTY_NOTICES.txt lists runtime dependencies.

## Deployment
Docker Compose is provided for local Redis-backed operation.

    docker compose up --build

Use http://127.0.0.1:3000 with the exact origin configured. Compose keeps Redis internal and enables an append-only volume. A normal compose down retains the volume. For a managed deployment, set NODE_ENV=production, REDIS_URL, HOST, PORT and PUBLIC_ORIGIN. PUBLIC_ORIGIN must be the exact browser origin without a trailing slash. Use a private Redis instance and a TLS reverse proxy with WebSocket upgrade support for /socket.io/. The service supports WebSocket only. Health is exposed at /health. Use synchronized clocks on replicas. Rooms expire after 24 hours without writes. Redis pub/sub carries whole-room snapshots, so deploy on a trusted, isolated Redis network. Each worker currently tracks all active rooms. Test capacity and failure recovery at your planned scale before public release.

Production review should include real-device GPU profiling, backup/restore and Redis reconnection drills, abusive traffic and nickname moderation tests, dependency review, access and privacy controls, rate limits at the edge and rights review for public use of the supplied data. Rate limits in this build are local to each worker. Private friend rooms do not include verified user accounts, global moderation or cross-device recovery. There is no claim of a guaranteed frame rate.

## Verification
See TEST_REPORT.md for the tested scope. The tools folder contains repeatable checks. Test server URLs must be isolated from live rooms.
