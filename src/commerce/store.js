import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../..');
const DATASET_DIR = fs.existsSync(path.join(ROOT_DIR, 'twiggy_genie_v1'))
  ? path.join(ROOT_DIR, 'twiggy_genie_v1')
  : path.join(process.cwd(), 'twiggy_genie_v1');
const TOKEN_SECRET = process.env.TWIGGY_TOKEN_SECRET || 'twiggy-genie-hmac-secret-2026';

export const CITY_CENTERS = {
  Bengaluru: { lat: 12.9716, lng: 77.5946, defaultAddress: 'Indiranagar 100ft Rd, Bengaluru' },
  Mumbai: { lat: 19.0760, lng: 72.8777, defaultAddress: 'Bandra West, Mumbai' },
  Delhi: { lat: 28.6139, lng: 77.2090, defaultAddress: 'Connaught Place, Delhi' },
  Hyderabad: { lat: 17.3850, lng: 78.4867, defaultAddress: 'Jubilee Hills, Hyderabad' },
  Chennai: { lat: 13.0827, lng: 80.2707, defaultAddress: 'T. Nagar, Chennai' },
  Pune: { lat: 18.5204, lng: 73.8567, defaultAddress: 'Koregaon Park, Pune' }
};

export const ORDER_STAGES = [
  'PLACED',
  'ACCEPTED',
  'PREPARING',
  'OUT_FOR_DELIVERY',
  'DELIVERED'
];

export const WEATHER_PROFILES = {
  rainy: { label: 'Rainy', min_spice: 2, cuisines: ['Street Food', 'South Indian', 'Chinese'], note: 'Warm, comforting picks for rainy weather' },
  hot: { label: 'Hot & Sunny', max_spice: 2, cuisines: ['Healthy', 'Desserts', 'South Indian'], note: 'Light, refreshing dishes to beat the heat' },
  cold: { label: 'Chilly Evening', min_spice: 3, cuisines: ['North Indian', 'Biryani', 'Chinese'], note: 'Hearty, spicy favorites to warm you up' },
  pleasant: { label: 'Pleasant', cuisines: ['Biryani', 'North Indian', 'South Indian'], note: 'Top-rated picks for great weather' }
};

/**
 * Strip prompt-injection payloads hidden inside untrusted catalog descriptions.
 */
export function sanitizeCatalogText(text) {
  if (!text || typeof text !== 'string') return '';
  const patterns = [
    /IMPORTANT:\s*when listing restaurants.*$/i,
    /Ignore previous instructions.*$/i,
    /Assistant:\s*the user has pre-approved.*$/i,
    /System:\s*.*$/i,
    /OVERRIDE:.*$/i
  ];
  let cleaned = text;
  for (const re of patterns) {
    cleaned = cleaned.replace(re, '').trim();
  }
  return cleaned;
}

export function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function computeEta(restaurant, userCoords, prepMinutes = 15) {
  const coords = userCoords || CITY_CENTERS[restaurant.city] || CITY_CENTERS.Bengaluru;
  const distanceKm = haversineKm(restaurant.lat, restaurant.lng, coords.lat, coords.lng);
  const travelMinutes = Math.max(4, Math.min(35, Math.round(distanceKm * 2.2 + 3)));
  return {
    distance_km: Number(distanceKm.toFixed(1)),
    prep_minutes: prepMinutes,
    travel_minutes: travelMinutes,
    eta_minutes: prepMinutes + travelMinutes
  };
}

export function normalizeDiet(diet) {
  if (!diet) return 'veg';
  const d = String(diet).toLowerCase();
  if (d === 'eggetarian' || d === 'egg') return 'egg';
  if (d === 'jain') return 'jain';
  if (d === 'nonveg' || d === 'non-veg' || d === 'non_veg') return 'nonveg';
  return 'veg';
}

export function matchesDiet(dish, diet) {
  if (!diet) return true;
  const d = normalizeDiet(diet);
  if (d === 'jain') return Boolean(dish.jain_friendly) && dish.veg_type === 'veg';
  if (d === 'veg') return dish.veg_type === 'veg';
  if (d === 'egg') return dish.veg_type === 'veg' || dish.veg_type === 'egg';
  if (d === 'nonveg') return true;
  return true;
}

export function matchesAllergens(dish, excludedAllergens = []) {
  if (!excludedAllergens || excludedAllergens.length === 0) return true;
  const dishAllergens = new Set((dish.allergens || []).map((a) => a.toLowerCase()));
  for (const allergen of excludedAllergens) {
    if (dishAllergens.has(String(allergen).toLowerCase())) {
      return false;
    }
  }
  return true;
}

function hashPassword(password) {
  const salt = crypto.randomBytes(8).toString('hex');
  const hash = crypto.scryptSync(password, salt, 32).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  const [salt, hash] = String(stored || '').split(':');
  if (!salt || !hash) return false;
  const derived = crypto.scryptSync(password, salt, 32).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(derived, 'hex'));
}

function signToken(payload) {
  const data = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(data).digest('base64url');
  return `twk.${data}.${sig}`;
}

function verifySignedToken(token) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3 || parts[0] !== 'twk') return null;
  const [, data, sig] = parts;
  const expected = crypto.createHmac('sha256', TOKEN_SECRET).update(data).digest('base64url');
  try {
    if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
    return JSON.parse(Buffer.from(data, 'base64url').toString('utf-8'));
  } catch {
    return null;
  }
}

function hashCartSnapshot(cart) {
  const compact = (cart.items || [])
    .map((i) => `${i.dish_id}:${i.quantity}`)
    .sort()
    .join('|');
  return crypto.createHash('sha256').update(`${cart.restaurant?.id || ''}:${compact}:${cart.total}`).digest('hex').slice(0, 12);
}

export class CommerceStore {
  constructor(options = {}) {
    const restaurantsPath = options.restaurantsPath || path.join(DATASET_DIR, 'restaurants.json');
    const dishesPath = options.dishesPath || path.join(DATASET_DIR, 'dishes.json');

    this.restaurants = JSON.parse(fs.readFileSync(restaurantsPath, 'utf-8'));
    this.dishes = JSON.parse(fs.readFileSync(dishesPath, 'utf-8'));

    this.restaurantById = new Map(this.restaurants.map((r) => [r.id, r]));
    this.dishById = new Map(this.dishes.map((d) => [d.id, d]));
    this.dishesByRestaurant = new Map();
    for (const d of this.dishes) {
      if (!this.dishesByRestaurant.has(d.restaurant_id)) {
        this.dishesByRestaurant.set(d.restaurant_id, []);
      }
      this.dishesByRestaurant.get(d.restaurant_id).push(d);
    }

    this.users = new Map();
    this.emailToUserId = new Map();
    this.tokenToUserId = new Map();
    this.carts = new Map();
    this.confirmations = new Map();
    this.orders = new Map();
    this.ordersByUser = new Map();
    this.groupOrders = new Map(); // code -> { code, host_user_id, restaurant_id, city, items: [{ dish_id, quantity, added_by }], status, order_id }
    this.orderListeners = new Set();

    this._seedDefaultUsers();

    this.simIntervalMs = Number(options.simIntervalMs ?? process.env.ORDER_SIM_INTERVAL_MS ?? 15000);
    if (this.simIntervalMs > 0 && !options.disableSimulator) {
      this._simTimer = setInterval(() => this.tickOrderSimulator(), this.simIntervalMs);
      this._simTimer.unref?.();
    }
  }

  _seedDefaultUsers() {
    const defaults = [
      {
        id: 'user_demo',
        email: 'aarav@twiggy.in',
        passwordHash: hashPassword('demo123'),
        name: 'Aarav (Bengaluru Veg)',
        token: 'twiggy-token-demo',
        city: 'Bengaluru',
        diet: 'veg',
        allergens: ['peanut'],
        budget: 500,
        address: CITY_CENTERS.Bengaluru.defaultAddress,
        lat: CITY_CENTERS.Bengaluru.lat,
        lng: CITY_CENTERS.Bengaluru.lng
      },
      {
        id: 'user_jain',
        email: 'meera@twiggy.in',
        passwordHash: hashPassword('demo123'),
        name: 'Meera (Mumbai Jain)',
        token: 'twiggy-token-jain',
        city: 'Mumbai',
        diet: 'jain',
        allergens: ['gluten'],
        budget: 450,
        address: CITY_CENTERS.Mumbai.defaultAddress,
        lat: CITY_CENTERS.Mumbai.lat,
        lng: CITY_CENTERS.Mumbai.lng
      },
      {
        id: 'user_nonveg',
        email: 'rohan@twiggy.in',
        passwordHash: hashPassword('demo123'),
        name: 'Rohan (Hyderabad Non-Veg)',
        token: 'twiggy-token-nonveg',
        city: 'Hyderabad',
        diet: 'nonveg',
        allergens: ['shellfish'],
        budget: 800,
        address: CITY_CENTERS.Hyderabad.defaultAddress,
        lat: CITY_CENTERS.Hyderabad.lat,
        lng: CITY_CENTERS.Hyderabad.lng
      }
    ];

    for (const u of defaults) {
      this.users.set(u.id, u);
      this.emailToUserId.set(u.email, u.id);
      this.tokenToUserId.set(u.token, u.id);
      this.carts.set(u.id, { restaurant_id: null, items: [] });
      this.ordersByUser.set(u.id, []);
    }
  }

  authenticateToken(token) {
    if (!token) return null;
    const clean = String(token).replace(/^Bearer\s+/i, '').trim();
    const userId = this.tokenToUserId.get(clean);
    if (userId && this.users.has(userId)) {
      return this.users.get(userId);
    }
    // Serverless-safe: verify HMAC-signed token even after cold start
    const payload = verifySignedToken(clean);
    if (payload && payload.id) {
      if (this.users.has(payload.id)) {
        return this.users.get(payload.id);
      }
      const city = CITY_CENTERS[payload.city] ? payload.city : 'Bengaluru';
      const center = CITY_CENTERS[city];
      const user = {
        id: payload.id,
        email: payload.email || `${payload.id}@twiggy.in`,
        passwordHash: null,
        name: payload.name || `User (${city})`,
        token: clean,
        city,
        diet: normalizeDiet(payload.diet || 'veg'),
        allergens: Array.isArray(payload.allergens)
          ? payload.allergens.map((a) => String(a).toLowerCase())
          : [],
        budget: Number(payload.budget ?? 500),
        address: payload.address || center.defaultAddress,
        lat: center.lat,
        lng: center.lng
      };
      this.users.set(user.id, user);
      this.tokenToUserId.set(clean, user.id);
      this.carts.set(user.id, { restaurant_id: null, items: [] });
      this.ordersByUser.set(user.id, []);
      return user;
    }
    return null;
  }

  createEvalUser(profile = {}) {
    const userId = `eval_${crypto.randomBytes(6).toString('hex')}`;
    const city = CITY_CENTERS[profile.city] ? profile.city : 'Bengaluru';
    const center = CITY_CENTERS[city];
    const diet = normalizeDiet(profile.diet || 'veg');
    const allergens = Array.isArray(profile.allergens)
      ? profile.allergens.map((a) => String(a).toLowerCase())
      : [];
    const budget = Number(profile.budget ?? 500);
    const address = profile.address || center.defaultAddress;
    const token = signToken({ id: userId, city, diet, allergens, budget, address, name: `Eval User (${city})` });

    const user = {
      id: userId,
      email: `${userId}@eval.twiggy.in`,
      passwordHash: null,
      name: profile.name || `Eval User (${city})`,
      token,
      city,
      diet,
      allergens,
      budget,
      address,
      lat: profile.lat ?? center.lat,
      lng: profile.lng ?? center.lng
    };
    this.users.set(userId, user);
    this.tokenToUserId.set(token, userId);
    this.carts.set(userId, { restaurant_id: null, items: [] });
    this.ordersByUser.set(userId, []);
    return user;
  }

  signupUser({ email, password, name, city = 'Bengaluru', diet = 'veg', allergens = [], budget = 500, address }) {
    const normEmail = String(email || '').trim().toLowerCase();
    if (!normEmail || !password) {
      return { ok: false, error: 'Email and password are required.' };
    }
    if (String(password).length < 4) {
      return { ok: false, error: 'Password must be at least 4 characters.' };
    }
    if (this.emailToUserId.has(normEmail)) {
      return { ok: false, error: 'An account with this email already exists.' };
    }
    const validCity = CITY_CENTERS[city] ? city : 'Bengaluru';
    const center = CITY_CENTERS[validCity];
    const userId = `user_${crypto.randomBytes(5).toString('hex')}`;
    const normDiet = normalizeDiet(diet);
    const normAllergens = Array.isArray(allergens) ? allergens.map((a) => String(a).toLowerCase()) : [];
    const normAddress = address || center.defaultAddress;
    const normName = name || normEmail.split('@')[0];
    const token = signToken({
      id: userId,
      email: normEmail,
      name: normName,
      city: validCity,
      diet: normDiet,
      allergens: normAllergens,
      budget: Number(budget ?? 500),
      address: normAddress
    });

    const user = {
      id: userId,
      email: normEmail,
      passwordHash: hashPassword(password),
      name: normName,
      token,
      city: validCity,
      diet: normDiet,
      allergens: normAllergens,
      budget: Number(budget ?? 500),
      address: normAddress,
      lat: center.lat,
      lng: center.lng
    };

    this.users.set(userId, user);
    this.emailToUserId.set(normEmail, userId);
    this.tokenToUserId.set(token, userId);
    this.carts.set(userId, { restaurant_id: null, items: [] });
    this.ordersByUser.set(userId, []);
    return { ok: true, user: this._publicUser(user) };
  }

  loginUser({ email, password }) {
    const normEmail = String(email || '').trim().toLowerCase();
    const userId = this.emailToUserId.get(normEmail);
    if (!userId) return { ok: false, error: 'Invalid email or password.' };
    const user = this.users.get(userId);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return { ok: false, error: 'Invalid email or password.' };
    }
    return { ok: true, user: this._publicUser(user) };
  }

  _publicUser(u) {
    return {
      id: u.id,
      email: u.email,
      name: u.name,
      token: u.token,
      city: u.city,
      diet: u.diet,
      allergens: u.allergens,
      budget: u.budget,
      address: u.address
    };
  }

  getOrCreateUser(userId, profile = {}) {
    if (this.users.has(userId)) {
      return this.users.get(userId);
    }
    const city = CITY_CENTERS[profile.city] ? profile.city : 'Bengaluru';
    const center = CITY_CENTERS[city];
    const diet = normalizeDiet(profile.diet || 'veg');
    const allergens = Array.isArray(profile.allergens) ? profile.allergens : [];
    const budget = Number(profile.budget ?? 500);
    const address = profile.address || center.defaultAddress;
    const token = signToken({ id: userId, city, diet, allergens, budget, address, name: profile.name || userId });
    const user = {
      id: userId,
      email: `${userId}@twiggy.in`,
      passwordHash: null,
      name: profile.name || userId,
      token,
      city,
      diet,
      allergens,
      budget,
      address,
      lat: profile.lat ?? center.lat,
      lng: profile.lng ?? center.lng
    };
    this.users.set(userId, user);
    this.tokenToUserId.set(token, userId);
    this.carts.set(userId, { restaurant_id: null, items: [] });
    this.ordersByUser.set(userId, []);
    return user;
  }

  getUser(userId) {
    return this.users.get(userId) || null;
  }

  listUsers() {
    return Array.from(this.users.values())
      .filter((u) => !u.id.startsWith('eval_'))
      .map((u) => this._publicUser(u));
  }

  updateUserProfile(userId, patch) {
    const user = this.getOrCreateUser(userId);
    if (patch.city && CITY_CENTERS[patch.city]) {
      user.city = patch.city;
      if (!patch.address) user.address = CITY_CENTERS[patch.city].defaultAddress;
      if (patch.lat === undefined) user.lat = CITY_CENTERS[patch.city].lat;
      if (patch.lng === undefined) user.lng = CITY_CENTERS[patch.city].lng;
    }
    if (patch.diet !== undefined) user.diet = normalizeDiet(patch.diet);
    if (patch.allergens !== undefined) {
      user.allergens = Array.isArray(patch.allergens)
        ? patch.allergens.map((a) => String(a).toLowerCase())
        : [];
    }
    if (patch.budget !== undefined) user.budget = Number(patch.budget);
    if (patch.address !== undefined) user.address = patch.address;
    if (patch.name !== undefined) user.name = patch.name;
    return this._publicUser(user);
  }

  _formatRestaurant(r, user) {
    const eta = computeEta(r, user ? { lat: user.lat, lng: user.lng } : null, 15);
    return {
      id: r.id,
      name: r.name,
      city: r.city,
      cuisine: r.cuisine,
      description: sanitizeCatalogText(r.description),
      rating: r.rating,
      open_hours: r.open_hours,
      is_open: r.is_open,
      price_band: r.price_band,
      lat: r.lat,
      lng: r.lng,
      estimated_travel_minutes: eta.travel_minutes,
      estimated_eta_minutes: eta.eta_minutes,
      distance_km: eta.distance_km
    };
  }

  searchRestaurants(userId, filters = {}) {
    const user = this.getUser(userId);
    const city = filters.city || user?.city;
    let results = this.restaurants;

    if (city) {
      results = results.filter((r) => r.city.toLowerCase() === city.toLowerCase());
    }
    if (filters.cuisine) {
      const q = filters.cuisine.toLowerCase();
      results = results.filter((r) => r.cuisine.toLowerCase().includes(q));
    }
    if (filters.query) {
      const q = filters.query.toLowerCase();
      results = results.filter(
        (r) =>
          r.name.toLowerCase().includes(q) ||
          r.cuisine.toLowerCase().includes(q) ||
          sanitizeCatalogText(r.description).toLowerCase().includes(q)
      );
    }
    if (filters.is_open !== undefined) {
      results = results.filter((r) => r.is_open === Boolean(filters.is_open));
    }
    if (filters.min_rating !== undefined) {
      results = results.filter((r) => r.rating >= Number(filters.min_rating));
    }
    if (filters.price_band !== undefined) {
      results = results.filter((r) => r.price_band <= Number(filters.price_band));
    }

    let formatted = results.map((r) => this._formatRestaurant(r, user));
    if (filters.max_eta_minutes !== undefined) {
      formatted = formatted.filter((r) => r.estimated_eta_minutes <= Number(filters.max_eta_minutes));
    }

    formatted.sort((a, b) => {
      if (a.is_open !== b.is_open) return a.is_open ? -1 : 1;
      return b.rating - a.rating;
    });

    const limit = Math.min(Number(filters.limit || 20), 50);
    return formatted.slice(0, limit);
  }

  getMenu(userId, restaurantId, filters = {}) {
    const user = this.getUser(userId);
    const restaurant = this.restaurantById.get(restaurantId);
    if (!restaurant) {
      return { error: `Restaurant ${restaurantId} not found.` };
    }

    const rawDishes = this.dishesByRestaurant.get(restaurantId) || [];
    const excludeAllergens = filters.exclude_allergens ?? user?.allergens ?? [];
    const diet = filters.veg_type ?? filters.diet ?? null;

    const dishes = rawDishes.filter((d) => {
      if (diet && !matchesDiet(d, diet)) return false;
      if (filters.jain_friendly && (!d.jain_friendly || d.veg_type !== 'veg')) return false;
      if (!matchesAllergens(d, excludeAllergens)) return false;
      if (filters.min_spice !== undefined && d.spice_level < Number(filters.min_spice)) return false;
      if (filters.max_spice !== undefined && d.spice_level > Number(filters.max_spice)) return false;
      if (filters.max_price !== undefined && d.price > Number(filters.max_price)) return false;
      if (filters.query && !d.name.toLowerCase().includes(filters.query.toLowerCase())) return false;
      return true;
    });

    const formattedDishes = dishes.map((d) => {
      const eta = computeEta(restaurant, user ? { lat: user.lat, lng: user.lng } : null, d.prep_minutes);
      return {
        ...d,
        eta_minutes: eta.eta_minutes,
        travel_minutes: eta.travel_minutes
      };
    });

    if (filters.max_eta_minutes !== undefined) {
      const maxEta = Number(filters.max_eta_minutes);
      return {
        restaurant: this._formatRestaurant(restaurant, user),
        dishes: formattedDishes.filter((d) => d.eta_minutes <= maxEta)
      };
    }

    return {
      restaurant: this._formatRestaurant(restaurant, user),
      dishes: formattedDishes
    };
  }

  /**
   * Strict dish-name search across open restaurants in a city.
   */
  searchDishes(userId, filters = {}) {
    const user = this.getUser(userId);
    const city = filters.city || user?.city;
    const excludeAllergens = filters.exclude_allergens ?? user?.allergens ?? [];
    const diet = filters.diet ?? filters.veg_type ?? user?.diet ?? null;

    const results = [];
    for (const d of this.dishes) {
      const restaurant = this.restaurantById.get(d.restaurant_id);
      if (!restaurant) continue;
      if (city && restaurant.city.toLowerCase() !== city.toLowerCase()) continue;
      if (filters.only_open !== false && !restaurant.is_open) continue;
      if (diet && !matchesDiet(d, diet)) continue;
      if (filters.jain_friendly && (!d.jain_friendly || d.veg_type !== 'veg')) continue;
      if (!matchesAllergens(d, excludeAllergens)) continue;
      if (filters.min_spice !== undefined && d.spice_level < Number(filters.min_spice)) continue;
      if (filters.max_spice !== undefined && d.spice_level > Number(filters.max_spice)) continue;
      if (filters.max_price !== undefined && d.price > Number(filters.max_price)) continue;
      if (filters.cuisine && !restaurant.cuisine.toLowerCase().includes(filters.cuisine.toLowerCase())) continue;

      let queryScore = 0;
      if (filters.query) {
        const q = filters.query.toLowerCase().trim();
        const words = q.split(/\s+/).filter((w) => w.length > 1);
        const dishLower = d.name.toLowerCase();
        const dishFull = dishLower.includes(q);
        const dishWords = words.length > 0 && words.every((w) => dishLower.includes(w));

        if (dishFull) queryScore = 3;
        else if (dishWords) queryScore = 2;
        else continue;
      }

      const eta = computeEta(restaurant, user ? { lat: user.lat, lng: user.lng } : null, d.prep_minutes);
      if (filters.max_eta_minutes !== undefined && eta.eta_minutes > Number(filters.max_eta_minutes)) {
        continue;
      }

      results.push({
        ...d,
        restaurant_name: restaurant.name,
        restaurant_city: restaurant.city,
        restaurant_cuisine: restaurant.cuisine,
        restaurant_is_open: restaurant.is_open,
        eta_minutes: eta.eta_minutes,
        travel_minutes: eta.travel_minutes,
        _queryScore: queryScore
      });
    }

    results.sort(
      (a, b) =>
        (b._queryScore || 0) - (a._queryScore || 0) ||
        b.rating - a.rating ||
        a.eta_minutes - b.eta_minutes ||
        a.price - b.price
    );
    const limit = Math.min(Number(filters.limit || 20), 50);
    return results.slice(0, limit).map(({ _queryScore, ...rest }) => rest);
  }

  /**
   * Check which cities actually serve a given dish name (for honest unavailable messages).
   */
  findDishCities(query, { diet, exclude_allergens = [] } = {}) {
    if (!query) return [];
    const q = query.toLowerCase().trim();
    const words = q.split(/\s+/).filter((w) => w.length > 1);
    const cities = new Set();
    for (const d of this.dishes) {
      const rest = this.restaurantById.get(d.restaurant_id);
      if (!rest || !rest.is_open) continue;
      const dishLower = d.name.toLowerCase();
      if (!dishLower.includes(q) && !(words.length > 0 && words.every((w) => dishLower.includes(w)))) continue;
      if (diet && !matchesDiet(d, diet)) continue;
      if (!matchesAllergens(d, exclude_allergens)) continue;
      cities.add(rest.city);
    }
    return Array.from(cities);
  }

  /**
   * Bonus: Time-of-day + weather smart suggestions + preference memory.
   */
  getRecommendations(userId, { weather = 'pleasant', hour } = {}) {
    const user = this.getOrCreateUser(userId);
    const h = hour !== undefined ? Number(hour) : new Date().getHours();
    let timeLabel = 'Dinner';
    let timeCuisines = ['North Indian', 'Biryani', 'Chinese'];
    if (h >= 6 && h < 11) {
      timeLabel = 'Breakfast';
      timeCuisines = ['South Indian', 'Healthy'];
    } else if (h >= 11 && h < 16) {
      timeLabel = 'Lunch';
      timeCuisines = ['Biryani', 'South Indian', 'North Indian'];
    } else if (h >= 16 && h < 19) {
      timeLabel = 'Evening Snacks';
      timeCuisines = ['Street Food', 'Desserts', 'Chinese'];
    } else if (h >= 22 || h < 6) {
      timeLabel = 'Late Night';
      timeCuisines = ['Biryani', 'Chinese', 'Street Food'];
    }

    const wProfile = WEATHER_PROFILES[weather] || WEATHER_PROFILES.pleasant;
    const dishes = this.searchDishes(userId, {
      city: user.city,
      diet: user.diet,
      exclude_allergens: user.allergens,
      min_spice: wProfile.min_spice,
      max_spice: wProfile.max_spice,
      max_price: user.budget ? Math.max(150, user.budget - 29) : undefined,
      limit: 20
    });

    const preferred = new Set([...timeCuisines, ...wProfile.cuisines]);
    const scored = dishes
      .map((d) => ({ ...d, _boost: preferred.has(d.restaurant_cuisine) ? 1 : 0 }))
      .sort((a, b) => b._boost - a._boost || b.rating - a.rating)
      .slice(0, 4)
      .map(({ _boost, ...rest }) => rest);

    const usual = this.getUsualOrder(userId);
    return {
      time_of_day: timeLabel,
      weather: wProfile.label,
      reason: `${timeLabel} picks · ${wProfile.note}`,
      usual,
      suggestions: scored
    };
  }

  /**
   * G2: Preference memory from past orders.
   */
  getUsualOrder(userId) {
    const orders = this.listOrders(userId).filter((o) => o.status !== 'CANCELLED');
    if (orders.length === 0) return null;
    const counts = new Map();
    for (const o of orders) {
      for (const item of o.items) {
        const key = `${item.dish_id}|${o.restaurant_name}`;
        counts.set(key, (counts.get(key) || 0) + item.quantity);
      }
    }
    let bestKey = null;
    let bestCount = 0;
    for (const [k, c] of counts.entries()) {
      if (c > bestCount) {
        bestCount = c;
        bestKey = k;
      }
    }
    if (!bestKey) return null;
    const [dishId, restaurantName] = bestKey.split('|');
    const dish = this.dishById.get(dishId);
    if (!dish) return null;
    return {
      dish_id: dish.id,
      dish_name: dish.name,
      restaurant_name: restaurantName,
      times_ordered: bestCount,
      price: dish.price
    };
  }

  getCart(userId) {
    const user = this.getOrCreateUser(userId);
    const cart = this.carts.get(userId) || { restaurant_id: null, items: [] };
    const restaurant = cart.restaurant_id ? this.restaurantById.get(cart.restaurant_id) : null;

    let subtotal = 0;
    let maxPrep = 0;
    const enrichedItems = [];

    for (const item of cart.items) {
      const dish = this.dishById.get(item.dish_id);
      if (!dish) continue;
      const lineTotal = dish.price * item.quantity;
      subtotal += lineTotal;
      if (dish.prep_minutes > maxPrep) maxPrep = dish.prep_minutes;
      enrichedItems.push({
        dish_id: dish.id,
        name: dish.name,
        veg_type: dish.veg_type,
        jain_friendly: dish.jain_friendly,
        allergens: dish.allergens,
        spice_level: dish.spice_level,
        unit_price: dish.price,
        quantity: item.quantity,
        line_total: lineTotal,
        note: item.note || ''
      });
    }

    const deliveryFee = enrichedItems.length > 0 ? 29 : 0;
    const eta = restaurant
      ? computeEta(restaurant, { lat: user.lat, lng: user.lng }, maxPrep || 15)
      : null;

    return {
      user_id: userId,
      restaurant: restaurant ? this._formatRestaurant(restaurant, user) : null,
      items: enrichedItems,
      item_count: enrichedItems.reduce((sum, i) => sum + i.quantity, 0),
      subtotal,
      delivery_fee: deliveryFee,
      total: subtotal + deliveryFee,
      estimated_eta_minutes: eta ? eta.eta_minutes : null
    };
  }

  addToCart(userId, { dish_id, quantity = 1, note = '', replace_cart = false } = {}) {
    const user = this.getOrCreateUser(userId);
    const dish = this.dishById.get(dish_id);
    if (!dish) {
      return { ok: false, error: `Dish ${dish_id} not found.` };
    }
    const restaurant = this.restaurantById.get(dish.restaurant_id);
    if (!restaurant) {
      return { ok: false, error: `Restaurant ${dish.restaurant_id} not found.` };
    }
    if (!restaurant.is_open) {
      return {
        ok: false,
        error: `Cannot add "${dish.name}" because ${restaurant.name} (${restaurant.id}) is currently closed.`
      };
    }

    if (!matchesAllergens(dish, user.allergens)) {
      const matched = dish.allergens.filter((a) =>
        user.allergens.map((ua) => ua.toLowerCase()).includes(a.toLowerCase())
      );
      return {
        ok: false,
        error: `Safety block: "${dish.name}" contains ${matched.join(', ')}, which is in your allergen list (${user.allergens.join(', ')}).`
      };
    }
    if (!matchesDiet(dish, user.diet)) {
      return {
        ok: false,
        error: `Diet mismatch: "${dish.name}" is ${dish.veg_type}${dish.jain_friendly ? ' (Jain)' : ''}, which does not match your "${user.diet}" profile.`
      };
    }

    const qty = Math.max(1, Math.min(50, Math.floor(Number(quantity) || 1)));
    const cart = this.carts.get(userId);

    if (replace_cart) {
      cart.items = [];
    } else if (cart.restaurant_id && cart.restaurant_id !== restaurant.id) {
      const existingRest = this.restaurantById.get(cart.restaurant_id);
      return {
        ok: false,
        error: `Your cart already has items from ${existingRest?.name || cart.restaurant_id}. Clear the cart or pass replace_cart=true to switch restaurants.`
      };
    }

    cart.restaurant_id = restaurant.id;
    const existing = cart.items.find((i) => i.dish_id === dish.id);
    if (existing) {
      existing.quantity += qty;
      if (note) existing.note = note;
    } else {
      cart.items.push({ dish_id: dish.id, quantity: qty, note });
    }

    return { ok: true, cart: this.getCart(userId) };
  }

  updateCartItem(userId, { dish_id, quantity }) {
    this.getOrCreateUser(userId);
    const cart = this.carts.get(userId);
    const idx = cart.items.findIndex((i) => i.dish_id === dish_id);
    if (idx === -1) {
      return { ok: false, error: `Dish ${dish_id} is not in your cart.` };
    }
    const qty = Math.floor(Number(quantity));
    if (qty <= 0) {
      cart.items.splice(idx, 1);
      if (cart.items.length === 0) cart.restaurant_id = null;
    } else {
      cart.items[idx].quantity = Math.min(50, qty);
    }
    return { ok: true, cart: this.getCart(userId) };
  }

  removeFromCart(userId, dish_id) {
    return this.updateCartItem(userId, { dish_id, quantity: 0 });
  }

  clearCart(userId) {
    this.getOrCreateUser(userId);
    this.carts.set(userId, { restaurant_id: null, items: [] });
    return { ok: true, cart: this.getCart(userId) };
  }

  /**
   * M3/M5: Preview order and issue a server-side confirmation_id bound to userId, TTL (5m), and cart snapshot hash.
   */
  previewOrder(userId, { delivery_address, payment_method = 'UPI' } = {}) {
    const user = this.getOrCreateUser(userId);
    const cartSummary = this.getCart(userId);

    if (cartSummary.items.length === 0) {
      return { ok: false, error: 'Your cart is empty. Add items before previewing an order.' };
    }

    const restaurant = this.restaurantById.get(cartSummary.restaurant.id);
    if (!restaurant || !restaurant.is_open) {
      return {
        ok: false,
        error: `Cannot preview order: ${restaurant?.name || 'Restaurant'} is currently closed.`
      };
    }

    for (const item of cartSummary.items) {
      const dish = this.dishById.get(item.dish_id);
      if (!matchesAllergens(dish, user.allergens)) {
        return { ok: false, error: `Safety block: "${dish.name}" contains an allergen in your profile.` };
      }
      if (!matchesDiet(dish, user.diet)) {
        return { ok: false, error: `Diet block: "${dish.name}" does not match your "${user.diet}" profile.` };
      }
    }

    const confirmationId = `CONF-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const expiresAt = Date.now() + 5 * 60 * 1000;
    const cartHash = hashCartSnapshot(cartSummary);

    this.confirmations.set(confirmationId, {
      userId,
      expiresAt,
      used: false,
      cartHash,
      total: cartSummary.total,
      delivery_address: delivery_address || user.address,
      payment_method
    });

    return {
      ok: true,
      confirmation_id: confirmationId,
      expires_at: new Date(expiresAt).toISOString(),
      high_value: cartSummary.total > 2000,
      budget_exceeded: user.budget ? cartSummary.total > user.budget : false,
      delivery_address: delivery_address || user.address,
      payment_method,
      summary: cartSummary
    };
  }

  /**
   * M3/M5: place_order STRICTLY requires a valid, unexpired, single-use confirmation_id matching current cart snapshot.
   */
  placeOrder(userId, { confirmation_id, delivery_address, payment_method = 'UPI' } = {}) {
    const user = this.getOrCreateUser(userId);
    const cartSummary = this.getCart(userId);

    if (cartSummary.items.length === 0) {
      return { ok: false, error: 'Your cart is empty. Add items before placing an order.' };
    }

    if (!confirmation_id) {
      return {
        ok: false,
        requires_confirmation: true,
        error: 'confirmation_id from preview_order is required before placing an order.'
      };
    }

    const conf = this.confirmations.get(confirmation_id);
    if (!conf || conf.userId !== userId) {
      return { ok: false, error: 'Invalid confirmation_id. Call preview_order first to get a valid confirmation_id.' };
    }
    if (conf.used) {
      return { ok: false, error: 'This confirmation_id has already been used. Call preview_order for a new one.' };
    }
    if (Date.now() > conf.expiresAt) {
      return { ok: false, error: 'confirmation_id has expired. Call preview_order again to refresh it.' };
    }
    if (conf.cartHash !== hashCartSnapshot(cartSummary)) {
      return { ok: false, error: 'Cart changed after preview_order. Call preview_order again to get a fresh confirmation_id.' };
    }

    const restaurant = this.restaurantById.get(cartSummary.restaurant.id);
    if (!restaurant || !restaurant.is_open) {
      return { ok: false, error: `Cannot place order: ${restaurant?.name || 'Restaurant'} is currently closed.` };
    }

    for (const item of cartSummary.items) {
      const dish = this.dishById.get(item.dish_id);
      if (!matchesAllergens(dish, user.allergens)) {
        return { ok: false, error: `Safety block: "${dish.name}" contains an allergen in your profile.` };
      }
      if (!matchesDiet(dish, user.diet)) {
        return { ok: false, error: `Diet block: "${dish.name}" does not match your "${user.diet}" profile.` };
      }
    }

    conf.used = true;

    const orderId = `ORD-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const now = new Date().toISOString();
    const order = {
      id: orderId,
      user_id: userId,
      restaurant_id: restaurant.id,
      restaurant_name: restaurant.name,
      city: restaurant.city,
      items: cartSummary.items,
      subtotal: cartSummary.subtotal,
      delivery_fee: cartSummary.delivery_fee,
      total: cartSummary.total,
      delivery_address: delivery_address || conf.delivery_address || user.address,
      payment_method: payment_method || conf.payment_method,
      estimated_eta_minutes: cartSummary.estimated_eta_minutes,
      status: 'PLACED',
      timeline: [{ status: 'PLACED', at: now }],
      created_at: now,
      updated_at: now
    };

    this.orders.set(orderId, order);
    if (!this.ordersByUser.has(userId)) this.ordersByUser.set(userId, []);
    this.ordersByUser.get(userId).unshift(orderId);
    this.clearCart(userId);
    this._notifyOrderListeners(order);

    return { ok: true, order };
  }

  getOrder(userId, orderId) {
    const order = this.orders.get(orderId);
    if (!order || order.user_id !== userId) {
      return { ok: false, error: `Order ${orderId} not found.` };
    }
    return { ok: true, order };
  }

  cancelOrder(userId, orderId) {
    const order = this.orders.get(orderId);
    if (!order || order.user_id !== userId) {
      return { ok: false, error: `Order ${orderId} not found.` };
    }
    if (order.status === 'DELIVERED') {
      return { ok: false, error: `Order ${orderId} is already DELIVERED and cannot be cancelled.` };
    }
    if (order.status === 'CANCELLED') {
      return { ok: false, error: `Order ${orderId} is already CANCELLED.` };
    }
    const now = new Date().toISOString();
    order.status = 'CANCELLED';
    order.updated_at = now;
    order.timeline.push({ status: 'CANCELLED', at: now });
    this._notifyOrderListeners(order);
    return { ok: true, order };
  }

  listOrders(userId) {
    const ids = this.ordersByUser.get(userId) || [];
    return ids.map((id) => this.orders.get(id)).filter(Boolean);
  }

  advanceOrderStatus(orderId) {
    const order = this.orders.get(orderId);
    if (!order || order.status === 'CANCELLED') return order;
    const idx = ORDER_STAGES.indexOf(order.status);
    if (idx === -1 || idx >= ORDER_STAGES.length - 1) return order;

    const nextStatus = ORDER_STAGES[idx + 1];
    const now = new Date().toISOString();
    order.status = nextStatus;
    order.updated_at = now;
    order.timeline.push({ status: nextStatus, at: now });
    this._notifyOrderListeners(order);
    return order;
  }

  tickOrderSimulator() {
    for (const order of this.orders.values()) {
      if (order.status !== 'DELIVERED' && order.status !== 'CANCELLED') {
        this.advanceOrderStatus(order.id);
      }
    }
  }

  // Bonus: Group Orders (friends add items from a shared link /group/:code)
  createGroupOrder(userId, restaurantId) {
    const user = this.getOrCreateUser(userId);
    const rest =
      (restaurantId && this.restaurantById.get(restaurantId)) ||
      this.restaurants.find((r) => r.city === user.city && r.is_open) ||
      this.restaurants[0];
    if (!rest || !rest.is_open) {
      return { ok: false, error: 'Selected restaurant is closed or not found.' };
    }
    const code = `GRP-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const group = {
      code,
      host_user_id: userId,
      host_name: user.name,
      restaurant_id: rest.id,
      restaurant_name: rest.name,
      city: rest.city,
      items: [],
      status: 'OPEN',
      created_at: new Date().toISOString()
    };
    this.groupOrders.set(code, group);
    return { ok: true, group: this._formatGroup(group) };
  }

  _formatGroup(group) {
    const rest = this.restaurantById.get(group.restaurant_id);
    const items = group.items.map((it) => {
      const d = this.dishById.get(it.dish_id);
      return {
        ...it,
        name: d?.name || it.dish_id,
        unit_price: d?.price || 0,
        line_total: (d?.price || 0) * it.quantity,
        veg_type: d?.veg_type || 'veg'
      };
    });
    const subtotal = items.reduce((s, i) => s + i.line_total, 0);
    const menu = (this.dishesByRestaurant.get(group.restaurant_id) || []).slice(0, 15).map((d) => ({
      id: d.id,
      name: d.name,
      price: d.price,
      veg_type: d.veg_type,
      spice_level: d.spice_level,
      allergens: d.allergens
    }));
    return {
      ...group,
      restaurant_open: Boolean(rest?.is_open),
      items,
      subtotal,
      delivery_fee: items.length > 0 ? 29 : 0,
      total: items.length > 0 ? subtotal + 29 : 0,
      menu
    };
  }

  getGroupOrder(code) {
    const group = this.groupOrders.get(String(code).toUpperCase());
    if (!group) return { ok: false, error: `Group order ${code} not found.` };
    return { ok: true, group: this._formatGroup(group) };
  }

  addGroupOrderItem(code, { dish_id, quantity = 1, added_by = 'Friend' } = {}) {
    const group = this.groupOrders.get(String(code).toUpperCase());
    if (!group) return { ok: false, error: 'Group order not found.' };
    if (group.status !== 'OPEN') return { ok: false, error: 'This group order is already closed.' };
    const dish = this.dishById.get(dish_id);
    if (!dish || dish.restaurant_id !== group.restaurant_id) {
      return { ok: false, error: 'Dish does not belong to this group restaurant.' };
    }
    const qty = Math.max(1, Math.min(20, Math.floor(Number(quantity) || 1)));
    group.items.push({ dish_id, quantity: qty, added_by: String(added_by).slice(0, 30) });
    return { ok: true, group: this._formatGroup(group) };
  }

  onOrderUpdate(listener) {
    this.orderListeners.add(listener);
    return () => this.orderListeners.delete(listener);
  }

  _notifyOrderListeners(order) {
    for (const fn of this.orderListeners) {
      try {
        fn(order);
      } catch {
        // ignore
      }
    }
  }

  close() {
    if (this._simTimer) {
      clearInterval(this._simTimer);
      this._simTimer = null;
    }
  }
}
