const state = {
  users: [],
  currentUserId: 'user_demo',
  messages: [],
  restaurants: [],
  dishes: [],
  activeCuisine: 'All',
  viewMode: 'dishes',
  searchQuery: '',
  sortBy: 'rating',
  voiceOutEnabled: false,
  isListening: false,
  orderEventSource: null
};

const CUISINE_VISUALS = {
  'South Indian': { emoji: '🥞', bg: 'linear-gradient(135deg,#fde68a,#f59e0b)' },
  'North Indian': { emoji: '🍛', bg: 'linear-gradient(135deg,#fed7aa,#ea580c)' },
  'Biryani': { emoji: '🍲', bg: 'linear-gradient(135deg,#fcd34d,#d97706)' },
  'Chinese': { emoji: '🍜', bg: 'linear-gradient(135deg,#fecaca,#dc2626)' },
  'Street Food': { emoji: '🥟', bg: 'linear-gradient(135deg,#fef08a,#eab308)' },
  'Desserts': { emoji: '🍮', bg: 'linear-gradient(135deg,#fbcfe8,#db2777)' },
  'Healthy': { emoji: '🥗', bg: 'linear-gradient(135deg,#bbf7d0,#16a34a)' },
  'Seafood': { emoji: '🦐', bg: 'linear-gradient(135deg,#bae6fd,#0284c7)' }
};

const DISH_EMOJIS = {
  dosa: '🥞', idli: '⚪', vada: '🍩', upma: '🥣', biryani: '🍲', paneer: '🧀',
  chicken: '🍗', mutton: '🍖', fish: '🐟', prawn: '🦐', crab: '🦀', egg: '🍳',
  noodles: '🍜', rice: '🍚', manchurian: '🥡', gulab: '🍡', rasmalai: '🍮',
  brownie: '🍫', custard: '🍨', chikki: '🍬', salad: '🥗', khichdi: '🥣',
  sprouts: '🌱', pav: '🍔', chaat: '🥙', pani: '🫧', bhel: '🥗', dabeli: '🥪',
  paratha: '🫓', chole: '🥘', thali: '🍱', roll: '🌯', dal: '🍲'
};

function getDishVisual(dish) {
  const name = (dish.name || '').toLowerCase();
  const base = CUISINE_VISUALS[dish.restaurant_cuisine] || { emoji: '🍽️', bg: 'linear-gradient(135deg,#fde68a,#fb923c)' };
  let emoji = base.emoji;
  for (const [k, v] of Object.entries(DISH_EMOJIS)) {
    if (name.includes(k)) { emoji = v; break; }
  }
  return { emoji, bg: base.bg };
}

const els = {
  headerProfileText: document.getElementById('headerProfileText'),
  profileSummaryPill: document.getElementById('profileSummaryPill'),
  voiceOutToggle: document.getElementById('voiceOutToggle'),
  openCartBtn: document.getElementById('openCartBtn'),
  headerCartCount: document.getElementById('headerCartCount'),
  stripCityLabel: document.getElementById('stripCityLabel'),
  cuisineTabs: document.getElementById('cuisineTabs'),
  catalogSearchInput: document.getElementById('catalogSearchInput'),
  heroStatsPill: document.getElementById('heroStatsPill'),
  heroAskGenieBtn: document.getElementById('heroAskGenieBtn'),
  avatarCircle: document.getElementById('avatarCircle'),
  sidebarUserName: document.getElementById('sidebarUserName'),
  sidebarUserSub: document.getElementById('sidebarUserSub'),
  userSelect: document.getElementById('userSelect'),
  toggleAuthBtn: document.getElementById('toggleAuthBtn'),
  authBox: document.getElementById('authBox'),
  authEmail: document.getElementById('authEmail'),
  authPassword: document.getElementById('authPassword'),
  loginBtn: document.getElementById('loginBtn'),
  signupBtn: document.getElementById('signupBtn'),
  authMsg: document.getElementById('authMsg'),
  citySelect: document.getElementById('citySelect'),
  dietSelect: document.getElementById('dietSelect'),
  allergensInput: document.getElementById('allergensInput'),
  budgetInput: document.getElementById('budgetInput'),
  addressInput: document.getElementById('addressInput'),
  saveProfileBtn: document.getElementById('saveProfileBtn'),
  weatherSelect: document.getElementById('weatherSelect'),
  recsContainer: document.getElementById('recsContainer'),
  mcpUrlBox: document.getElementById('mcpUrlBox'),
  mcpTokenBox: document.getElementById('mcpTokenBox'),
  copyMcpConfigBtn: document.getElementById('copyMcpConfigBtn'),
  catalogTitle: document.getElementById('catalogTitle'),
  catalogSubtitle: document.getElementById('catalogSubtitle'),
  viewDishesBtn: document.getElementById('viewDishesBtn'),
  viewRestaurantsBtn: document.getElementById('viewRestaurantsBtn'),
  sortSelect: document.getElementById('sortSelect'),
  catalogGrid: document.getElementById('catalogGrid'),
  floatingGenieBtn: document.getElementById('floatingGenieBtn'),
  genieDrawer: document.getElementById('genieDrawer'),
  closeGenieBtn: document.getElementById('closeGenieBtn'),
  newChatBtn: document.getElementById('newChatBtn'),
  chatMessages: document.getElementById('chatMessages'),
  chatForm: document.getElementById('chatForm'),
  chatInput: document.getElementById('chatInput'),
  micBtn: document.getElementById('micBtn'),
  sendBtn: document.getElementById('sendBtn'),
  cartDrawer: document.getElementById('cartDrawer'),
  closeCartBtn: document.getElementById('closeCartBtn'),
  groupOrderBtn: document.getElementById('groupOrderBtn'),
  groupLinkBanner: document.getElementById('groupLinkBanner'),
  clearCartBtn: document.getElementById('clearCartBtn'),
  cartContainer: document.getElementById('cartContainer'),
  ordersContainer: document.getElementById('ordersContainer'),
  toast: document.getElementById('toast')
};

function apiHeaders() {
  return { 'Content-Type': 'application/json', 'x-user-id': state.currentUserId };
}

function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function formatSimpleMarkdown(text) {
  return escapeHtml(text)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`]+)`/g, '<code>$1</code>');
}

function showToast(msg) {
  els.toast.textContent = msg;
  els.toast.classList.remove('hidden');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => els.toast.classList.add('hidden'), 2400);
}

function speakText(text) {
  if (!state.voiceOutEnabled || !('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const clean = text.replace(/[*`>#-]/g, ' ').replace(/\s+/g, ' ').trim();
  const u = new SpeechSynthesisUtterance(clean);
  u.lang = 'en-IN';
  u.rate = 1.02;
  window.speechSynthesis.speak(u);
}

function currentUser() {
  return state.users.find((u) => u.id === state.currentUserId) || null;
}

function syncUserFields() {
  const u = currentUser();
  if (!u) return;
  const dietLabel = (u.diet === 'egg' ? 'EGGETARIAN' : u.diet).toUpperCase();
  els.headerProfileText.textContent = `${u.city} • ${dietLabel} • ₹${u.budget || 500}`;
  els.stripCityLabel.textContent = u.city.toUpperCase();
  els.avatarCircle.textContent = (u.name || 'U')[0].toUpperCase();
  els.sidebarUserName.textContent = u.name;
  els.sidebarUserSub.textContent = `${u.city} • ${dietLabel}${u.allergens?.length ? ` • No ${u.allergens.join(', ')}` : ''}`;

  els.citySelect.value = u.city;
  els.dietSelect.value = u.diet === 'egg' ? 'eggetarian' : u.diet;
  els.allergensInput.value = (u.allergens || []).join(', ');
  els.budgetInput.value = u.budget || 500;
  els.addressInput.value = u.address || '';

  els.mcpUrlBox.textContent = `${window.location.origin}/mcp`;
  els.mcpTokenBox.textContent = `Bearer ${u.token}`;
}

async function loadUsers() {
  const res = await fetch('/api/users');
  const data = await res.json();
  state.users = data.users;
  els.userSelect.innerHTML = state.users
    .map((u) => `<option value="${u.id}">${escapeHtml(u.name)}</option>`)
    .join('');
  els.userSelect.value = state.currentUserId;
  syncUserFields();
}

async function loadCatalog() {
  const u = currentUser();
  if (!u) return;
  const [rRes, dRes] = await Promise.all([
    fetch(`/api/restaurants?city=${encodeURIComponent(u.city)}&limit=50`, { headers: apiHeaders() }),
    fetch(`/api/dishes?city=${encodeURIComponent(u.city)}&limit=50`, { headers: apiHeaders() })
  ]);
  const rData = await rRes.json();
  const dData = await dRes.json();

  state.restaurants = rData.restaurants || [];
  state.dishes = dData.dishes || [];

  const openCount = state.restaurants.filter((r) => r.is_open).length;
  els.heroStatsPill.textContent = `${openCount} open restaurants & ${state.dishes.length}+ safe dishes in ${u.city}`;

  renderCuisineTabs();
  renderCatalog();
}

function renderCuisineTabs() {
  const openRests = state.restaurants.filter((r) => r.is_open);
  const counts = {};
  for (const r of openRests) {
    counts[r.cuisine] = (counts[r.cuisine] || 0) + 1;
  }
  const tabs = [['All', openRests.length], ...Object.entries(counts).sort((a, b) => b[1] - a[1])];

  els.cuisineTabs.innerHTML = tabs
    .map(
      ([name, count]) =>
        `<button class="cuisine-tab ${state.activeCuisine === name ? 'active' : ''}" data-cuisine="${escapeHtml(name)}">${escapeHtml(name)} (${count})</button>`
    )
    .join('');

  els.cuisineTabs.querySelectorAll('.cuisine-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeCuisine = btn.dataset.cuisine;
      renderCuisineTabs();
      renderCatalog();
      document.getElementById('menuSection').scrollIntoView({ behavior: 'smooth' });
    });
  });
}

function renderCatalog() {
  const u = currentUser();
  if (!u) return;
  const q = state.searchQuery.toLowerCase().trim();
  const dietLabel = (u.diet === 'egg' ? 'EGGETARIAN' : u.diet).toUpperCase();

  if (state.viewMode === 'dishes') {
    let list = state.dishes.filter((d) => {
      if (state.activeCuisine !== 'All' && d.restaurant_cuisine !== state.activeCuisine) return false;
      if (q && !d.name.toLowerCase().includes(q) && !d.restaurant_name.toLowerCase().includes(q) && !d.restaurant_cuisine.toLowerCase().includes(q)) return false;
      return true;
    });

    if (state.sortBy === 'eta') list.sort((a, b) => a.eta_minutes - b.eta_minutes);
    else if (state.sortBy === 'price_asc') list.sort((a, b) => a.price - b.price);
    else if (state.sortBy === 'spice_desc') list.sort((a, b) => b.spice_level - a.spice_level);
    else list.sort((a, b) => b.rating - a.rating);

    els.catalogTitle.textContent = `Dishes in ${u.city}`;
    els.catalogSubtitle.textContent = `${list.length} safe dishes matching ${dietLabel}${u.allergens?.length ? ` • No ${u.allergens.join(', ')}` : ''}`;

    if (!list.length) {
      els.catalogGrid.innerHTML = `<div class="pref-card" style="grid-column:1/-1;"><p class="tiny-note">No dishes match your search. Try another cuisine or ask Genie!</p></div>`;
      return;
    }

    els.catalogGrid.innerHTML = list
      .slice(0, 24)
      .map((d) => {
        const vis = getDishVisual(d);
        const spice = '🌶️'.repeat(Math.max(1, d.spice_level));
        const dotCls = d.veg_type === 'nonveg' ? 'nonveg' : d.veg_type === 'egg' ? 'egg' : '';
        return `
          <article class="dish-card">
            <div class="dish-thumb" style="background:${vis.bg}">
              <span>${vis.emoji}</span>
              <span class="badge-eta">⏱ ${d.eta_minutes} mins</span>
              <span class="badge-rating">★ ${d.rating}</span>
            </div>
            <div class="dish-body">
              <div class="dish-title-row">
                <span class="diet-dot ${dotCls}"></span>
                <span class="dish-name">${escapeHtml(d.name)}</span>
              </div>
              <div class="dish-rest">${escapeHtml(d.restaurant_name)} · ${escapeHtml(d.restaurant_cuisine)}</div>
              <div class="dish-tags">
                <span class="mini-tag">${spice}</span>
                ${d.jain_friendly ? '<span class="mini-tag jain">Jain</span>' : ''}
                ${(d.allergens || []).map((a) => `<span class="mini-tag">${escapeHtml(a)}</span>`).join('')}
              </div>
              <div class="dish-footer">
                <span class="dish-price">₹${d.price}</span>
                <button class="btn-add" onclick="quickAddDish('${d.id}', '${escapeHtml(d.name).replace(/'/g, '')}')">+ Add</button>
              </div>
            </div>
          </article>`;
      })
      .join('');
  } else {
    let list = state.restaurants.filter((r) => {
      if (state.activeCuisine !== 'All' && r.cuisine !== state.activeCuisine) return false;
      if (q && !r.name.toLowerCase().includes(q) && !r.cuisine.toLowerCase().includes(q)) return false;
      return true;
    });

    els.catalogTitle.textContent = `Restaurants in ${u.city}`;
    els.catalogSubtitle.textContent = `${list.length} restaurants (${list.filter((r) => r.is_open).length} open)`;

    els.catalogGrid.innerHTML = list
      .map((r) => {
        const vis = CUISINE_VISUALS[r.cuisine] || { emoji: '🍽️', bg: 'linear-gradient(135deg,#fde68a,#fb923c)' };
        return `
          <article class="dish-card">
            <div class="dish-thumb" style="background:${vis.bg}">
              <span>${vis.emoji}</span>
              <span class="badge-eta">⏱ ~${r.estimated_eta_minutes}m</span>
              <span class="badge-rating" style="background:${r.is_open ? '#139a5b' : '#b91c1c'}">${r.is_open ? `★ ${r.rating}` : 'CLOSED'}</span>
            </div>
            <div class="dish-body">
              <div class="dish-name">${escapeHtml(r.name)}</div>
              <div class="dish-rest">${escapeHtml(r.cuisine)} · ${escapeHtml(r.open_hours)}</div>
              <p class="tiny-note" style="margin-top:2px;">${escapeHtml(r.description)}</p>
              <div class="dish-footer">
                <span class="mini-tag ${r.is_open ? 'jain' : 'closed'}">${r.is_open ? 'Open Now' : 'Closed'}</span>
                <button class="btn-add" ${r.is_open ? '' : 'disabled'} onclick="askGenieMenu('${escapeHtml(r.name).replace(/'/g, '')}')">Ask Menu</button>
              </div>
            </div>
          </article>`;
      })
      .join('');
  }
}

window.quickAddDish = async (dishId, dishName) => {
  const res = await fetch('/api/cart/items', {
    method: 'POST',
    headers: apiHeaders(),
    body: JSON.stringify({ dish_id: dishId, quantity: 1, replace_cart: false })
  });
  let data = await res.json();
  if (!data.ok && /already has items/.test(data.error || '')) {
    const retry = await fetch('/api/cart/items', {
      method: 'POST',
      headers: apiHeaders(),
      body: JSON.stringify({ dish_id: dishId, quantity: 1, replace_cart: true })
    });
    data = await retry.json();
  }
  if (!data.ok) {
    showToast(`🛡️ ${data.error}`);
    return;
  }
  renderCart(data.cart);
  showToast(`Added ${dishName} to cart!`);
};

window.askGenieMenu = (restName) => {
  els.genieDrawer.classList.remove('hidden');
  sendChatMessage(`order from ${restName}`);
};

async function saveProfile() {
  const allergens = els.allergensInput.value
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const res = await fetch('/api/profile', {
    method: 'PUT',
    headers: apiHeaders(),
    body: JSON.stringify({
      city: els.citySelect.value,
      diet: els.dietSelect.value,
      allergens,
      budget: Number(els.budgetInput.value || 500),
      address: els.addressInput.value
    })
  });
  const data = await res.json();
  const idx = state.users.findIndex((u) => u.id === state.currentUserId);
  if (idx !== -1) state.users[idx] = { ...state.users[idx], ...data.profile };
  state.activeCuisine = 'All';
  syncUserFields();
  await loadCatalog();
  await loadRecommendations();
  showToast('Preferences saved!');
}

async function loadRecommendations() {
  const weather = els.weatherSelect.value || 'pleasant';
  const res = await fetch(`/api/recommendations?weather=${encodeURIComponent(weather)}`, { headers: apiHeaders() });
  const data = await res.json();
  const usualHtml = data.usual
    ? `<div style="background:#e6f6ec;padding:6px 8px;border-radius:8px;font-size:11.5px;margin-bottom:4px;">⭐ <strong>Your usual:</strong> ${escapeHtml(data.usual.dish_name)}</div>`
    : '';
  els.recsContainer.innerHTML =
    `<div class="tiny-note">${escapeHtml(data.reason)}</div>` +
    usualHtml +
    (data.suggestions || [])
      .slice(0, 3)
      .map(
        (d) => `
      <div class="rec-row">
        <div><strong>${escapeHtml(d.name)}</strong><div class="tiny-note">₹${d.price} · ${d.eta_minutes}m</div></div>
        <button class="btn-add-mini" onclick="quickAddDish('${d.id}', '${escapeHtml(d.name).replace(/'/g, '')}')">+ Add</button>
      </div>`
      )
      .join('');
}

async function refreshCart() {
  const res = await fetch('/api/cart', { headers: apiHeaders() });
  const data = await res.json();
  renderCart(data.cart);
}

function renderCart(cart) {
  els.headerCartCount.textContent = cart?.item_count || 0;
  if (!cart || !cart.items || cart.items.length === 0) {
    els.cartContainer.innerHTML = '<p class="tiny-note">Your cart is empty. Add a dish or ask Genie!</p>';
    return;
  }
  const itemsHtml = cart.items
    .map(
      (i) => `
      <div class="cart-item">
        <div><strong>${escapeHtml(i.name)}</strong><div class="tiny-note">₹${i.unit_price} × ${i.quantity} = ₹${i.line_total}</div></div>
        <div class="qty-controls">
          <button class="qty-btn" onclick="updateQty('${i.dish_id}', ${i.quantity - 1})">-</button>
          <span>${i.quantity}</span>
          <button class="qty-btn" onclick="updateQty('${i.dish_id}', ${i.quantity + 1})">+</button>
        </div>
      </div>`
    )
    .join('');

  els.cartContainer.innerHTML = `
    <div class="tiny-note" style="margin-bottom:6px;">From <strong>${escapeHtml(cart.restaurant?.name || '')}</strong> · ETA ~${cart.estimated_eta_minutes} mins</div>
    ${itemsHtml}
    <div class="cart-summary">
      <div class="cart-row"><span>Subtotal</span><span>₹${cart.subtotal}</span></div>
      <div class="cart-row"><span>Delivery Fee</span><span>₹${cart.delivery_fee}</span></div>
      <div class="cart-row cart-total"><span>Total</span><span>₹${cart.total}</span></div>
    </div>
    <button class="btn-terracotta full-width" style="margin-top:10px;" onclick="confirmOrderFromCart()">Confirm &amp; Place Order</button>
  `;
}

window.updateQty = async (dishId, qty) => {
  const res = await fetch(`/api/cart/items/${dishId}`, {
    method: 'PATCH',
    headers: apiHeaders(),
    body: JSON.stringify({ quantity: qty })
  });
  const data = await res.json();
  if (data.cart) renderCart(data.cart);
};

window.confirmOrderFromCart = () => {
  els.cartDrawer.classList.add('hidden');
  els.genieDrawer.classList.remove('hidden');
  sendChatMessage('yes');
};

async function refreshOrders() {
  const res = await fetch('/api/orders', { headers: apiHeaders() });
  const data = await res.json();
  const orders = data.orders || [];
  if (!orders.length) {
    els.ordersContainer.innerHTML = '<p class="tiny-note">No orders placed yet.</p>';
    return;
  }
  const STAGES = ['PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED'];
  els.ordersContainer.innerHTML = orders
    .map((o) => {
      const idx = STAGES.indexOf(o.status);
      const isC = o.status === 'CANCELLED';
      const bars = STAGES.map((_, i) =>
        isC ? '<div class="stage-seg"></div>' : o.status === 'DELIVERED' || i < idx ? '<div class="stage-seg done"></div>' : i === idx ? '<div class="stage-seg active"></div>' : '<div class="stage-seg"></div>'
      ).join('');
      const cls = o.status === 'DELIVERED' ? 'delivered' : isC ? 'cancelled' : '';
      return `
        <div class="order-box">
          <div class="order-head"><span>${escapeHtml(o.id)} · ₹${o.total}</span><span class="status-pill ${cls}">${o.status}</span></div>
          <div class="tiny-note">${escapeHtml(o.restaurant_name)} · ETA ${o.estimated_eta_minutes}m</div>
          <div class="stages-bar">${bars}</div>
          ${o.status !== 'DELIVERED' && !isC ? `<div class="two-col"><button class="pill-mini" onclick="advanceOrder('${o.id}')">Advance</button><button class="pill-mini" style="color:#b91c1c;" onclick="cancelOrderUi('${o.id}')">Cancel</button></div>` : ''}
        </div>`;
    })
    .join('');
}

window.advanceOrder = async (id) => {
  await fetch(`/api/orders/${id}/advance`, { method: 'POST', headers: apiHeaders() });
  refreshOrders();
};
window.cancelOrderUi = async (id) => {
  await fetch(`/api/orders/${id}/cancel`, { method: 'POST', headers: apiHeaders() });
  refreshOrders();
};

function connectOrderStream() {
  if (state.orderEventSource) state.orderEventSource.close();
  const es = new EventSource(`/api/orders/stream?user_id=${encodeURIComponent(state.currentUserId)}`);
  es.onmessage = () => refreshOrders();
  state.orderEventSource = es;
}

function showGroupBanner(group) {
  if (!group?.code) return;
  const url = `${window.location.origin}/group/${group.code}`;
  els.groupLinkBanner.classList.remove('hidden');
  els.groupLinkBanner.innerHTML = `<strong>Group Link:</strong> <a href="${url}" target="_blank" style="color:#0e7a46;">${escapeHtml(group.code)}</a> — <span style="cursor:pointer;text-decoration:underline;" onclick="navigator.clipboard.writeText('${url}');showToast('Group URL copied!')">Copy</span>`;
}
window.showToast = showToast;

// Genie SSE Chat
async function sendChatMessage(text) {
  const trimmed = text.trim();
  if (!trimmed) return;
  els.sendBtn.disabled = true;

  const userDiv = document.createElement('div');
  userDiv.className = 'msg user';
  userDiv.innerHTML = `<div class="msg-bubble">${escapeHtml(trimmed)}</div>`;
  els.chatMessages.appendChild(userDiv);
  state.messages.push({ role: 'user', content: trimmed });

  const wrap = document.createElement('div');
  wrap.className = 'msg assistant';
  const toolsWrap = document.createElement('div');
  const bubble = document.createElement('div');
  bubble.className = 'msg-bubble';
  bubble.textContent = 'Thinking...';
  wrap.appendChild(toolsWrap);
  wrap.appendChild(bubble);
  els.chatMessages.appendChild(wrap);
  els.chatMessages.scrollTop = els.chatMessages.scrollHeight;

  const toolCards = new Map();
  let fullReply = '';

  try {
    const resp = await fetch('/api/chat', {
      method: 'POST',
      headers: apiHeaders(),
      body: JSON.stringify({ messages: state.messages })
    });
    const reader = resp.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n\n');
      buffer = lines.pop() || '';
      for (const line of lines) {
        if (!line.startsWith('data: ')) continue;
        const evt = JSON.parse(line.slice(6));
        if (evt.type === 'tool_call') {
          const card = document.createElement('div');
          card.className = 'tool-call-card';
          card.innerHTML = `<div class="tool-call-header"><span class="tool-name">✓ ${escapeHtml(evt.name)}</span><span class="tool-status pending">running...</span></div><details><summary class="tiny-note" style="cursor:pointer;margin-top:3px;">Inspect</summary><pre class="tool-json">${escapeHtml(JSON.stringify(evt.args || {}, null, 2))}</pre></details>`;
          toolsWrap.appendChild(card);
          toolCards.set(evt.id, card);
        } else if (evt.type === 'tool_result') {
          const card = toolCards.get(evt.id);
          if (card) {
            const st = card.querySelector('.tool-status');
            st.classList.remove('pending');
            st.textContent = `${evt.durationMs}ms`;
            card.querySelector('.tool-json').textContent = `ARGS:\n${JSON.stringify(evt.args || {}, null, 2)}\n\nRESULT:\n${JSON.stringify(evt.result, null, 2)}`;
          }
        } else if (evt.type === 'token') {
          fullReply += evt.text;
          bubble.innerHTML = formatSimpleMarkdown(fullReply);
        } else if (evt.type === 'cart') {
          renderCart(evt.cart);
        } else if (evt.type === 'group') {
          showGroupBanner(evt.group);
          els.cartDrawer.classList.remove('hidden');
        } else if (evt.type === 'order') {
          refreshOrders();
          loadRecommendations();
        } else if (evt.type === 'done') {
          if (!fullReply && evt.reply) {
            fullReply = evt.reply;
            bubble.innerHTML = formatSimpleMarkdown(fullReply);
          }
          state.messages.push({ role: 'assistant', content: fullReply });
          speakText(fullReply);
        } else if (evt.type === 'error') {
          bubble.textContent = `Error: ${evt.error}`;
        }
        els.chatMessages.scrollTop = els.chatMessages.scrollHeight;
      }
    }
  } catch (err) {
    bubble.textContent = `Connection error: ${err.message}`;
  } finally {
    els.sendBtn.disabled = false;
    refreshCart();
    refreshOrders();
  }
}

// Voice Input
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let recognition = null;
if (SpeechRecognition) {
  recognition = new SpeechRecognition();
  recognition.lang = 'en-IN';
  recognition.onresult = (e) => {
    const t = e.results[0][0].transcript;
    els.chatInput.value = t;
    sendChatMessage(t);
  };
  recognition.onend = () => { state.isListening = false; els.micBtn.classList.remove('listening'); };
  recognition.onerror = () => { state.isListening = false; els.micBtn.classList.remove('listening'); };
}

// Event Listeners
els.floatingGenieBtn.addEventListener('click', () => { els.genieDrawer.classList.remove('hidden'); els.chatInput.focus(); });
els.heroAskGenieBtn.addEventListener('click', () => { els.genieDrawer.classList.remove('hidden'); els.chatInput.focus(); });
els.closeGenieBtn.addEventListener('click', () => els.genieDrawer.classList.add('hidden'));
els.openCartBtn.addEventListener('click', () => { refreshCart(); refreshOrders(); els.cartDrawer.classList.remove('hidden'); });
els.closeCartBtn.addEventListener('click', () => els.cartDrawer.classList.add('hidden'));
els.profileSummaryPill.addEventListener('click', () => document.getElementById('menuSection').scrollIntoView({ behavior: 'smooth' }));

els.genieDrawer.addEventListener('click', (e) => { if (e.target === els.genieDrawer) els.genieDrawer.classList.add('hidden'); });
els.cartDrawer.addEventListener('click', (e) => { if (e.target === els.cartDrawer) els.cartDrawer.classList.add('hidden'); });

els.catalogSearchInput.addEventListener('input', (e) => { state.searchQuery = e.target.value; renderCatalog(); });
els.sortSelect.addEventListener('change', (e) => { state.sortBy = e.target.value; renderCatalog(); });
els.viewDishesBtn.addEventListener('click', () => { state.viewMode = 'dishes'; els.viewDishesBtn.classList.add('active'); els.viewRestaurantsBtn.classList.remove('active'); renderCatalog(); });
els.viewRestaurantsBtn.addEventListener('click', () => { state.viewMode = 'restaurants'; els.viewRestaurantsBtn.classList.add('active'); els.viewDishesBtn.classList.remove('active'); renderCatalog(); });

els.userSelect.addEventListener('change', async () => {
  state.currentUserId = els.userSelect.value;
  state.activeCuisine = 'All';
  state.messages = [];
  syncUserFields();
  await loadCatalog();
  await refreshCart();
  await refreshOrders();
  await loadRecommendations();
  connectOrderStream();
});

els.saveProfileBtn.addEventListener('click', saveProfile);
els.weatherSelect.addEventListener('change', loadRecommendations);

els.toggleAuthBtn.addEventListener('click', () => els.authBox.classList.toggle('hidden'));
async function handleAuth(endpoint) {
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: els.authEmail.value.trim(), password: els.authPassword.value, city: els.citySelect.value, diet: els.dietSelect.value })
  });
  const data = await res.json();
  if (!data.ok) { els.authMsg.textContent = data.error; return; }
  els.authMsg.textContent = `Signed in: ${data.user.email}`;
  state.currentUserId = data.user.id;
  await loadUsers();
  await loadCatalog();
  await refreshCart();
  await refreshOrders();
  connectOrderStream();
}
els.loginBtn.addEventListener('click', () => handleAuth('/api/auth/login'));
els.signupBtn.addEventListener('click', () => handleAuth('/api/auth/signup'));

els.groupOrderBtn.addEventListener('click', async () => {
  const res = await fetch('/api/groups', { method: 'POST', headers: apiHeaders(), body: JSON.stringify({}) });
  const data = await res.json();
  if (data.ok) showGroupBanner(data.group);
});

els.clearCartBtn.addEventListener('click', async () => {
  await fetch('/api/cart', { method: 'DELETE', headers: apiHeaders() });
  refreshCart();
});

els.chatForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const v = els.chatInput.value;
  els.chatInput.value = '';
  sendChatMessage(v);
});

document.querySelectorAll('.chip').forEach((b) => b.addEventListener('click', () => sendChatMessage(b.dataset.prompt)));
els.newChatBtn.addEventListener('click', () => {
  state.messages = [];
  els.chatMessages.innerHTML = '<div class="msg assistant"><div class="msg-bubble">New conversation started. What are you craving?</div></div>';
});

els.micBtn.addEventListener('click', () => {
  if (!recognition) { showToast('Voice input requires Chrome or Edge.'); return; }
  if (state.isListening) recognition.stop();
  else { state.isListening = true; els.micBtn.classList.add('listening'); recognition.start(); }
});

els.voiceOutToggle.addEventListener('click', () => {
  state.voiceOutEnabled = !state.voiceOutEnabled;
  els.voiceOutToggle.classList.toggle('on', state.voiceOutEnabled);
  els.voiceOutToggle.textContent = `🔊 Voice: ${state.voiceOutEnabled ? 'ON' : 'OFF'}`;
  if (!state.voiceOutEnabled && 'speechSynthesis' in window) window.speechSynthesis.cancel();
});

els.copyMcpConfigBtn.addEventListener('click', () => {
  const u = currentUser();
  navigator.clipboard.writeText(JSON.stringify({
    mcpServers: { twiggy: { url: `${window.location.origin}/mcp`, headers: { Authorization: `Bearer ${u?.token || 'twiggy-token-demo'}` } } }
  }, null, 2));
  showToast('MCP Client JSON copied!');
});

(async function init() {
  await loadUsers();
  await loadCatalog();
  await refreshCart();
  await refreshOrders();
  await loadRecommendations();
  connectOrderStream();
})();
