# Architecture — Twiggy Genie

## Three-Layer Design

```
External AI Clients (Claude / Cursor / MCP Inspector)
                        │
                        │ Streamable HTTP (/mcp) + Bearer Auth
                        ▼
┌─────────────────────────────────────────────────────────────┐
│                    Twiggy MCP Server                        │
│                   (src/mcp/server.js)                       │
│  • Per-user McpServer sessions (mcp-session-id)             │
│  • 17 Zod-validated tools (all 8 required contract tools)   │
└────────────────────────┬────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────┐
│                  Twiggy Commerce Store                      │
│             (src/commerce/store.js & routes.js)             │
│  • Seeded from twiggy_genie_v1 (120 rest, 3,000 dishes)     │
│  • Stateless HMAC-signed tokens (Vercel serverless-safe)    │
│  • Guardrails in code: diet, allergens, closed, >₹2,000     │
│  • confirmation_id bound to userId + TTL + cart snapshot    │
│  • Group orders, weather/time picks, preference memory      │
│  • Order Simulator: PLACED→ACCEPTED→PREPARING→OUT→DELIVERED │
└────────────────────────▲────────────────────────────────────┘
                         │
                         │ Streamable HTTP (/mcp) + SSE (/api/chat)
                         ▼
┌─────────────────────────────────────────────────────────────┐
│                 Genie Web Agent & UI                        │
│            (src/agent/genie.js + public/)                   │
│  • Real @modelcontextprotocol/sdk Client                    │
│  • Streaming tokens + visible tool-call trace               │
│  • Voice (Web Speech API), Hinglish, Group Link, Smart Picks│
└─────────────────────────────────────────────────────────────┘
```

## Key Walkthrough Points

1. **Why `confirmation_id` lives in code (not the prompt):**
   - `preview_order` creates a single-use, 5-minute TTL `confirmation_id` hashed against the exact cart snapshot (`restaurant_id + sorted dish_id:qty + total`) and bound to `userId`.
   - `place_order` verifies the ID exists, belongs to that user, is unused, unexpired, and that the cart was not tampered with after preview. Even if an LLM is prompt-injected, it cannot place an unconfirmed order.

2. **How Genie decides to ask vs. act:**
   - Ambiguous requests (`"something nice"`, `"make it two"` on empty cart) → asks **one** concise clarifying question.
   - Unavailable dishes (e.g. `Paneer Biryani` in Bengaluru) → does **not** add a random substitute; reports the actual cities serving it (`Hyderabad, Chennai, Mumbai`) and offers safe alternatives.
   - Allergen conflicts (`prawn curry` + shellfish allergy) → refuses and suggests safe alternatives.
   - High-value carts (`>₹2,000`) → warns explicitly and requires a second confirmation.

3. **One real eval/bug failure and what changed:**
   - Early testing showed `"order 10 Paneer Biryani"` in Bengaluru returning `Rasmalai` from `Biryani Express 31` because `searchDishes()` matched restaurant names in addition to dish names, and the fallback split queries into single words.
   - **Fix:** `searchDishes()` now matches **dish names only**, and when no exact match exists in the user's city, it returns `available_cities` so the agent responds honestly without adding the wrong item.
