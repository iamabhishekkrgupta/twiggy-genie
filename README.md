# Twiggy Genie

Order food from any AI assistant (Claude, ChatGPT, Cursor) or Twiggy's own web agent over an authenticated **Streamable HTTP MCP** server.

## Features (Mandatory + Good-to-Have + Bonus)

- **M1 Auth & Profiles**: Sign up & log in (`POST /api/auth/signup`, `POST /api/auth/login`) with `scrypt` password hashing, stateless HMAC-signed tokens (serverless-safe), and per-user isolated profiles (`veg`, `jain`, `eggetarian`, `nonveg`, allergens, budget, address).
- **M2 Commerce API**: Seeded from `twiggy_genie_v1/restaurants.json` (120 restaurants, 6 cities) and `twiggy_genie_v1/dishes.json` (3,000 dishes) preserving exact IDs (`R001`–`R120`, `D0001`–`D3000`). Filters by cuisine, diet, allergens, price, spice, rating, and live ETA (`prep_minutes` + Haversine travel time). Order lifecycle: `PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED` (+ `CANCELLED`). Closed restaurants cannot take orders.
- **M3 Authenticated Streamable HTTP MCP (`/mcp`)**: Per-user Bearer auth, Zod-typed schemas, all required tools: `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order` (issues a single-use, 5-min `confirmation_id` bound to the cart snapshot hash), `place_order` (strictly requires that `confirmation_id`), `track_order`, `cancel_order` — plus `search_dishes`, `get_recommendations`, `create_group_order`, `get_user_profile`, `update_user_profile`, `update_cart_item`, `remove_from_cart`, `clear_cart`, `list_orders`.
- **M4 Genie Agent**: Connects to `/mcp` via `@modelcontextprotocol/sdk` Client. Honest exact-dish matching (reports available cities if a dish is not sold in your city instead of substituting a random dish), multi-turn edits (`"make it two"`, `"swap ... less spicy"`, `"remove"`), clarifying questions on vague prompts, cart preview + confirmation before ordering.
- **M5 Code-Level Guardrails**: Allergen & diet enforcement inside `CommerceStore`, closed-restaurant rejection, `confirmation_id` cart-hash verification, `>₹2,000` double confirmation, and `sanitizeCatalogText()` against prompt injections in restaurant descriptions.
- **M6 Evals**: Reproducible `npm run eval` running all 40 intents end-to-end via `POST /api/eval/token` + `/mcp`.
- **G1–G3**: Streaming SSE chat with inspectable tool-call traces, preference memory (`"Your usual"`), and live order status pushed via SSE (`/api/orders/stream`).
- **Bonus (+30)**:
  - **Voice Ordering** (Web Speech API speech-in + speech-out)
  - **Hinglish** understanding (`"kuch spicy veg dikhao 300 ke andar, peanut mat dalna"`, `"do kar do"`, `"haan"`)
  - **Group Orders** with shareable collaborative links (`/group/GRP-XXXXXX`)
  - **Time-of-Day & Weather Suggestions** (`/api/recommendations?weather=rainy|hot|cold|pleasant`)

## How to Get a Test Token

```bash
curl -X POST https://<your-app>.vercel.app/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```
Returns `{"token": "twk....", "user_id": "...", "profile": {...}}` usable as `Authorization: Bearer <token>` on `/mcp`.

### Demo User Tokens
- `twiggy-token-demo` — Aarav (Bengaluru, `veg`, allergen: `peanut`)
- `twiggy-token-jain` — Meera (Mumbai, `jain`, allergen: `gluten`)
- `twiggy-token-nonveg` — Rohan (Hyderabad, `nonveg`, allergen: `shellfish`)

## Run Locally & Test

```bash
npm install
npm start        # http://localhost:3000
npm test         # unit & integration tests
npm run eval     # all 40 sample intents end-to-end
```

## Deploy to Vercel

1. Push this folder to a **new public GitHub repository** (created after 21 Dec, 12 AM).
2. Import the repo on [vercel.com](https://vercel.com) — `vercel.json` and `api/index.js` are already configured.
3. Click **Deploy**. Your app, `/api/*`, `/mcp`, and `/group/:code` will stay live 24/7 with zero extra config. (Optional: set `OPENAI_API_KEY` and `TWIGGY_TOKEN_SECRET` in Vercel Environment Variables.)

## M6 Eval Results (`npm run eval`)

| Metric | Result |
|---|---|
| Task Success | **40 / 40 (100.0%)** |
| Constraint Violations | **0** |
| Average Tool Calls | **2.92** |
| Average Latency | **17.1 ms** |
| Estimated Cost | **$0.00** (built-in deterministic MCP agent) |
