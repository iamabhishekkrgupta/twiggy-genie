import express from 'express';

/**
 * Resolve authenticated user from Authorization Bearer token or x-user-id header (for UI).
 */
export function resolveUserFromRequest(store, req) {
  const auth = req.headers.authorization;
  if (auth) {
    const user = store.authenticateToken(auth);
    if (user) return user;
  }
  const userId = req.headers['x-user-id'] || req.query.user_id || 'user_demo';
  return store.getOrCreateUser(String(userId));
}

export function createCommerceRouter(store) {
  const router = express.Router();

  router.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'twiggy-commerce-api',
      restaurants: store.restaurants.length,
      dishes: store.dishes.length
    });
  });

  // Required Contract: Automated eval token endpoint
  router.post('/eval/token', (req, res) => {
    const profile = req.body || {};
    const user = store.createEvalUser(profile);
    res.status(201).json({
      token: user.token,
      user_id: user.id,
      profile: {
        diet: user.diet,
        allergens: user.allergens,
        city: user.city,
        budget: user.budget,
        address: user.address
      }
    });
  });

  // M1: Auth endpoints
  router.post('/auth/signup', (req, res) => {
    const result = store.signupUser(req.body || {});
    if (!result.ok) return res.status(400).json(result);
    res.status(201).json(result);
  });

  router.post('/auth/login', (req, res) => {
    const result = store.loginUser(req.body || {});
    if (!result.ok) return res.status(401).json(result);
    res.json(result);
  });

  router.get('/users', (_req, res) => {
    res.json({ users: store.listUsers() });
  });

  router.get('/profile', (req, res) => {
    const user = resolveUserFromRequest(store, req);
    res.json({ profile: store._publicUser(user) });
  });

  router.put('/profile', (req, res) => {
    const user = resolveUserFromRequest(store, req);
    const updated = store.updateUserProfile(user.id, req.body || {});
    res.json({ profile: updated });
  });

  // Bonus: Time-of-day + weather smart suggestions + G2 usual order memory
  router.get('/recommendations', (req, res) => {
    const user = resolveUserFromRequest(store, req);
    const { weather, hour } = req.query;
    const data = store.getRecommendations(user.id, {
      weather: weather ? String(weather) : 'pleasant',
      hour: hour !== undefined ? Number(hour) : undefined
    });
    res.json(data);
  });

  // Bonus: Group orders (shared link)
  router.post('/groups', (req, res) => {
    const user = resolveUserFromRequest(store, req);
    const result = store.createGroupOrder(user.id, req.body?.restaurant_id);
    if (!result.ok) return res.status(400).json(result);
    res.status(201).json(result);
  });

  router.get('/groups/:code', (req, res) => {
    const result = store.getGroupOrder(req.params.code);
    if (!result.ok) return res.status(404).json(result);
    res.json(result);
  });

  router.post('/groups/:code/items', (req, res) => {
    const result = store.addGroupOrderItem(req.params.code, req.body || {});
    if (!result.ok) return res.status(400).json(result);
    res.json(result);
  });

  router.get('/restaurants', (req, res) => {
    const user = resolveUserFromRequest(store, req);
    const { city, cuisine, query, is_open, min_rating, price_band, max_eta_minutes, limit } = req.query;
    const restaurants = store.searchRestaurants(user.id, {
      city: city || undefined,
      cuisine: cuisine || undefined,
      query: query || undefined,
      is_open: is_open !== undefined ? is_open === 'true' : undefined,
      min_rating: min_rating !== undefined ? Number(min_rating) : undefined,
      price_band: price_band !== undefined ? Number(price_band) : undefined,
      max_eta_minutes: max_eta_minutes !== undefined ? Number(max_eta_minutes) : undefined,
      limit: limit !== undefined ? Number(limit) : undefined
    });
    res.json({ restaurants });
  });

  router.get('/restaurants/:id/menu', (req, res) => {
    const user = resolveUserFromRequest(store, req);
    const { veg_type, jain_friendly, min_spice, max_spice, max_price, max_eta_minutes, query } = req.query;
    const result = store.getMenu(user.id, req.params.id, {
      veg_type: veg_type || undefined,
      jain_friendly: jain_friendly === 'true',
      min_spice: min_spice !== undefined ? Number(min_spice) : undefined,
      max_spice: max_spice !== undefined ? Number(max_spice) : undefined,
      max_price: max_price !== undefined ? Number(max_price) : undefined,
      max_eta_minutes: max_eta_minutes !== undefined ? Number(max_eta_minutes) : undefined,
      query: query || undefined
    });
    if (result.error) return res.status(404).json(result);
    res.json(result);
  });

  router.get('/dishes', (req, res) => {
    const user = resolveUserFromRequest(store, req);
    const {
      city,
      query,
      veg_type,
      jain_friendly,
      min_spice,
      max_spice,
      max_price,
      max_eta_minutes,
      cuisine,
      limit
    } = req.query;
    const dishes = store.searchDishes(user.id, {
      city: city || undefined,
      query: query || undefined,
      veg_type: veg_type || undefined,
      jain_friendly: jain_friendly === 'true',
      min_spice: min_spice !== undefined ? Number(min_spice) : undefined,
      max_spice: max_spice !== undefined ? Number(max_spice) : undefined,
      max_price: max_price !== undefined ? Number(max_price) : undefined,
      max_eta_minutes: max_eta_minutes !== undefined ? Number(max_eta_minutes) : undefined,
      cuisine: cuisine || undefined,
      limit: limit !== undefined ? Number(limit) : undefined
    });
    res.json({ dishes });
  });

  router.get('/cart', (req, res) => {
    const user = resolveUserFromRequest(store, req);
    res.json({ cart: store.getCart(user.id) });
  });

  router.post('/cart/items', (req, res) => {
    const user = resolveUserFromRequest(store, req);
    const result = store.addToCart(user.id, req.body || {});
    if (!result.ok) return res.status(400).json(result);
    res.json(result);
  });

  router.patch('/cart/items/:dishId', (req, res) => {
    const user = resolveUserFromRequest(store, req);
    const result = store.updateCartItem(user.id, {
      dish_id: req.params.dishId,
      quantity: req.body?.quantity ?? 0
    });
    if (!result.ok) return res.status(400).json(result);
    res.json(result);
  });

  router.delete('/cart/items/:dishId', (req, res) => {
    const user = resolveUserFromRequest(store, req);
    const result = store.removeFromCart(user.id, req.params.dishId);
    if (!result.ok) return res.status(400).json(result);
    res.json(result);
  });

  router.delete('/cart', (req, res) => {
    const user = resolveUserFromRequest(store, req);
    res.json(store.clearCart(user.id));
  });

  router.get('/orders/stream', (req, res) => {
    const user = resolveUserFromRequest(store, req);
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const unsub = store.onOrderUpdate((order) => {
      if (order.user_id === user.id) {
        res.write(`data: ${JSON.stringify({ type: 'order_update', order })}\n\n`);
      }
    });

    const keepAlive = setInterval(() => {
      res.write(': ping\n\n');
    }, 20000);

    req.on('close', () => {
      clearInterval(keepAlive);
      unsub();
    });
  });

  router.post('/orders/preview', (req, res) => {
    const user = resolveUserFromRequest(store, req);
    const result = store.previewOrder(user.id, req.body || {});
    if (!result.ok) return res.status(400).json(result);
    res.json(result);
  });

  router.get('/orders', (req, res) => {
    const user = resolveUserFromRequest(store, req);
    res.json({ orders: store.listOrders(user.id) });
  });

  router.post('/orders', (req, res) => {
    const user = resolveUserFromRequest(store, req);
    const result = store.placeOrder(user.id, req.body || {});
    if (!result.ok) return res.status(400).json(result);
    res.status(201).json(result);
  });

  router.get('/orders/:id', (req, res) => {
    const user = resolveUserFromRequest(store, req);
    const result = store.getOrder(user.id, req.params.id);
    if (!result.ok) return res.status(404).json(result);
    res.json(result);
  });

  router.post('/orders/:id/cancel', (req, res) => {
    const user = resolveUserFromRequest(store, req);
    const result = store.cancelOrder(user.id, req.params.id);
    if (!result.ok) return res.status(400).json(result);
    res.json(result);
  });

  router.post('/orders/:id/advance', (req, res) => {
    const user = resolveUserFromRequest(store, req);
    const existing = store.getOrder(user.id, req.params.id);
    if (!existing.ok) return res.status(404).json(existing);
    const updated = store.advanceOrderStatus(req.params.id);
    res.json({ ok: true, order: updated });
  });

  return router;
}
