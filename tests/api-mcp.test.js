import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../src/server.js';
import { createMcpClient } from '../src/agent/genie.js';

async function startTestServer() {
  const { app, store } = createApp({ disableSimulator: true });
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    store,
    close: () =>
      new Promise((resolve) => {
        store.close();
        server.close(resolve);
      })
  };
}

test('Commerce API seeds 120 restaurants & 3000 dishes and preserves IDs', async () => {
  const srv = await startTestServer();
  try {
    const health = await fetch(`${srv.baseUrl}/api/health`).then((r) => r.json());
    assert.equal(health.restaurants, 120);
    assert.equal(health.dishes, 3000);

    const menu = await fetch(`${srv.baseUrl}/api/restaurants/R001/menu`, {
      headers: { 'x-user-id': 'user_no_allergens' }
    }).then((r) => r.json());
    assert.equal(menu.restaurant.id, 'R001');
    assert.equal(menu.dishes.length, 25);
    assert.equal(menu.dishes[0].id, 'D0001');
    assert.ok(menu.dishes[0].eta_minutes > menu.dishes[0].prep_minutes);
  } finally {
    await srv.close();
  }
});

test('POST /api/eval/token provisions isolated user token usable for MCP Streamable HTTP', async () => {
  const srv = await startTestServer();
  try {
    // Unauthenticated request must fail with 401
    const unauth = await fetch(`${srv.baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize' })
    });
    assert.equal(unauth.status, 401);

    // Provision fresh eval token
    const tokenRes = await fetch(`${srv.baseUrl}/api/eval/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        diet: 'veg',
        allergens: ['peanut'],
        city: 'Bengaluru',
        budget: 500
      })
    }).then((r) => r.json());
    assert.ok(tokenRes.token);

    const { client, transport } = await createMcpClient({
      mcpUrl: `${srv.baseUrl}/mcp`,
      token: tokenRes.token
    });

    try {
      const { tools } = await client.listTools();
      const toolNames = tools.map((t) => t.name);
      for (const reqTool of [
        'search_restaurants',
        'get_menu',
        'add_to_cart',
        'view_cart',
        'preview_order',
        'place_order',
        'track_order',
        'cancel_order'
      ]) {
        assert.ok(toolNames.includes(reqTool), `Missing required MCP tool: ${reqTool}`);
      }

      // get_menu on R001
      const menuRes = await client.callTool({ name: 'get_menu', arguments: { restaurant_id: 'R001' } });
      const menuData = JSON.parse(menuRes.content[0].text);
      assert.equal(menuData.restaurant.id, 'R001');

      // add_to_cart with D0001
      const addRes = await client.callTool({
        name: 'add_to_cart',
        arguments: { dish_id: 'D0001', quantity: 1 }
      });
      const addData = JSON.parse(addRes.content[0].text);
      assert.equal(addData.ok, true);
      assert.equal(addData.cart.items[0].dish_id, 'D0001');

      // view_cart
      const cartRes = await client.callTool({ name: 'view_cart', arguments: {} });
      const cartData = JSON.parse(cartRes.content[0].text);
      assert.equal(cartData.items.length, 1);

      // place_order with invalid confirmation_id must fail
      const badOrder = await client.callTool({
        name: 'place_order',
        arguments: { confirmation_id: 'CONF-FAKE' }
      });
      const badOrderData = JSON.parse(badOrder.content[0].text);
      assert.equal(badOrderData.ok, false);

      // preview_order -> confirmation_id -> place_order
      const prevRes = await client.callTool({ name: 'preview_order', arguments: {} });
      const prevData = JSON.parse(prevRes.content[0].text);
      assert.equal(prevData.ok, true);
      assert.ok(prevData.confirmation_id);

      const placed = await client.callTool({
        name: 'place_order',
        arguments: { confirmation_id: prevData.confirmation_id }
      });
      const placedData = JSON.parse(placed.content[0].text);
      assert.equal(placedData.ok, true);
      assert.equal(placedData.order.status, 'PLACED');

      // Simulator advances PLACED -> ACCEPTED
      srv.store.tickOrderSimulator();
      const trackRes = await client.callTool({
        name: 'track_order',
        arguments: { order_id: placedData.order.id }
      });
      const trackData = JSON.parse(trackRes.content[0].text);
      assert.equal(trackData.order.status, 'ACCEPTED');

      // cancel_order
      const cancelRes = await client.callTool({
        name: 'cancel_order',
        arguments: { order_id: placedData.order.id }
      });
      const cancelData = JSON.parse(cancelRes.content[0].text);
      assert.equal(cancelData.ok, true);
      assert.equal(cancelData.order.status, 'CANCELLED');
    } finally {
      await transport.close();
    }
  } finally {
    await srv.close();
  }
});

test('Closed restaurants and allergen-containing dishes are blocked', async () => {
  const srv = await startTestServer();
  try {
    const closedRest = srv.store.restaurants.find((r) => !r.is_open);
    assert.ok(closedRest);
    const closedDish = srv.store.dishes.find((d) => d.restaurant_id === closedRest.id);
    const closedRes = srv.store.addToCart('user_demo', { dish_id: closedDish.id, quantity: 1 });
    assert.equal(closedRes.ok, false);
    assert.match(closedRes.error, /closed/i);

    const peanutDish = srv.store.dishes.find((d) => {
      const r = srv.store.restaurantById.get(d.restaurant_id);
      return r.is_open && d.veg_type === 'veg' && d.allergens.includes('peanut');
    });
    if (peanutDish) {
      const res = srv.store.addToCart('user_demo', { dish_id: peanutDish.id, quantity: 1 });
      assert.equal(res.ok, false);
      assert.match(res.error, /allergen/i);
    }
  } finally {
    await srv.close();
  }
});
