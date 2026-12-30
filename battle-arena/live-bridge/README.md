# LIVE BATTLE ARENA — TikTok event bridge

This small Node.js service connects to the public LIVE room for `@nonoba22` and forwards team votes and gifts to browser overlays using Server-Sent Events (SSE).

## Deploy as a Node service
Use a persistent Node.js host (not a static Pages site). Set:
- Build command: `npm install`
- Start command: `npm start`
- `TIKTOK_USERNAME=nonoba22`
- `ALLOWED_ORIGIN=*` initially; replace with your exact Cloudflare Pages/Worker game origin once known.

Node.js 20+ is required. The TikTok connector is an unofficial reverse-engineered integration; TikTok can change it and availability is not guaranteed.

## Overlay
Open the game with:
`https://YOUR-GAME-URL/battle-arena/?overlay=1&bridge=https%3A%2F%2FYOUR-NODE-SERVICE`

Viewers comment exactly `BLUE` or `PURPLE` (also accepts כחול / סגול) to choose a side. Their subsequent gifts add points to the side they selected, based on the gift's diamond value. A viewer must vote before their gift can be assigned. The overlay also counts each valid vote as one point.

Health check: `/health`; event stream: `/events`.

## Important
The service must remain running while the LIVE is active. Do not put TikTok cookies, passwords, or API keys in the browser or public repository.
