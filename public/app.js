const state = {
  users: [],
  currentUserId: 'user_demo',
  messages: [],
  orderEventSource: null,
  voiceOutEnabled: false,
  isListening: false
};

const els = {
  landingView: document.getElementById('landingView'),
  genieWorkspace: document.getElementById('genieWorkspace'),
  openGenieNavBtn: document.getElementById('openGenieNavBtn'),
  openGenieHeroBtn: document.getElementById('openGenieHeroBtn'),
  backToLandingBtn: document.getElementById('backToLandingBtn'),
  landingMcpUrl: document.getElementById('landingMcpUrl'),
  landingMcpToken: document.getElementById('landingMcpToken'),
  landingMcpJson: document.getElementById('landingMcpJson'),
  liveStatusText: document.getElementById('liveStatusText'),
  toggleAuthBtn: document.getElementById('toggleAuthBtn'),
  authBox: document.getElementById('authBox'),
  authEmail: document.getElementById('authEmail'),
  authPassword: document.getElementById('authPassword'),
  loginBtn: document.getElementById('loginBtn'),
  signupBtn: document.getElementById('signupBtn'),
  authMsg: document.getElementById('authMsg'),
  userSelect: document.getElementById('userSelect'),
  citySelect: document.getElementById('citySelect'),
  dietSelect: document.getElementById('dietSelect'),
  allergensInput: document.getElementById('allergensInput'),
  addressInput: document.getElementById('addressInput'),
  saveProfileBtn: document.getElementById('saveProfileBtn'),
  mcpUrlBox: document.getElementById('mcpUrlBox'),
  mcpTokenBox: document.getElementById('mcpTokenBox'),
  copyMcpConfigBtn: document.getElementById('copyMcpConfigBtn'),
  llmKeyInput: document.getElementById('llmKeyInput'),
  llmModelInput: document.getElementById('llmModelInput'),
  llmBaseUrlInput: document.getElementById('llmBaseUrlInput'),
  chatMessages: document.getElementById('chatMessages'),
  chatForm: document.getElementById('chatForm'),
  chatInput: document.getElementById('chatInput'),
  micBtn: document.getElementById('micBtn'),
  voiceOutToggle: document.getElementById('voiceOutToggle'),
  sendBtn: document.getElementById('sendBtn'),
  newChatBtn: document.getElementById('newChatBtn'),
  cartContainer: document.getElementById('cartContainer'),
  groupOrderBtn: document.getElementById('groupOrderBtn'),
  groupLinkBanner: document.getElementById('groupLinkBanner'),
  weatherSelect: document.getElementById('weatherSelect'),
  recsContainer: document.getElementById('recsContainer'),
  clearCartBtn: document.getElementById('clearCartBtn'),
  ordersContainer: document.getElementById('ordersContainer')
};

function openGenieWorkspace() {
  els.landingView.classList.add('hidden');
  els.genieWorkspace.classList.remove('hidden');
  els.chatInput.focus();
}

function showLandingView() {
  els.genieWorkspace.classList.add('hidden');
  els.landingView.classList.remove('hidden');
}

function apiHeaders() {
  return {
    'Content-Type': 'application/json',
    'x-user-id': state.currentUserId
  };
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function formatSimpleMarkdown(text) {
  return escapeHtml(text)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`]+)`/g, '<code>$1</code>');
}

function speakText(text) {
  if (!state.voiceOutEnabled || !('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const clean = text.replace(/[*`>#-]/g, ' ').replace(/\s+/g, ' ').trim();
  const utter = new SpeechSynthesisUtterance(clean);
  utter.lang = 'en-IN';
  utter.rate = 1.02;
  window.speechSynthesis.speak(utter);
}

async function loadHealth() {
  try {
    const res = await fetch('/api/health');
    const data = await res.json();
    els.liveStatusText.textContent = `OK · ${data.restaurants} restaurants · ${data.dishes} dishes · /mcp ready`;
  } catch {
    els.liveStatusText.textContent = 'Offline';
  }
}

async function loadUsers() {
  const res = await fetch('/api/users');
  const data = await res.json();
  state.users = data.users;
  els.userSelect.innerHTML = '';
  for (const u of state.users) {
    const opt = document.createElement('option');
    opt.value = u.id;
    opt.textContent = u.name;
    els.userSelect.appendChild(opt);
  }
  els.userSelect.value = state.currentUserId;
  syncUserFields();
}

function syncUserFields() {
  const user = state.users.find((u) => u.id === state.currentUserId);
  if (!user) return;
  const mcpUrl = `${window.location.origin}/mcp`;
  els.citySelect.value = user.city;
  els.dietSelect.value = user.diet === 'egg' ? 'eggetarian' : user.diet;
  els.allergensInput.value = (user.allergens || []).join(', ');
  els.addressInput.value = user.address || '';
  els.mcpUrlBox.textContent = mcpUrl;
  els.mcpTokenBox.textContent = `Bearer ${user.token}`;

  els.landingMcpUrl.textContent = `Endpoint: ${mcpUrl}`;
  els.landingMcpToken.textContent = `Authorization: Bearer ${user.token}`;
  els.landingMcpJson.textContent = JSON.stringify(
    {
      mcpServers: {
        twiggy: {
          url: mcpUrl,
          headers: { Authorization: `Bearer ${user.token}` }
        }
      }
    },
    null,
    2
  );
}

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
      address: els.addressInput.value
    })
  });
  const data = await res.json();
  const idx = state.users.findIndex((u) => u.id === state.currentUserId);
  if (idx !== -1) state.users[idx] = { ...state.users[idx], ...data.profile };
  syncUserFields();
  els.saveProfileBtn.textContent = 'Saved!';
  setTimeout(() => (els.saveProfileBtn.textContent = 'Save Profile'), 1200);
}

async function refreshCart() {
  const res = await fetch('/api/cart', { headers: apiHeaders() });
  const data = await res.json();
  renderCart(data.cart);
}

function renderCart(cart) {
  if (!cart || !cart.items || cart.items.length === 0) {
    els.cartContainer.innerHTML = '<p class="muted">Your cart is empty.</p>';
    return;
  }

  const itemsHtml = cart.items
    .map(
      (item) => `
      <div class="cart-item">
        <div class="cart-item-info">
          <div><strong>${escapeHtml(item.name)}</strong></div>
          <div class="cart-item-sub">₹${item.unit_price} × ${item.quantity} = ₹${item.line_total}</div>
        </div>
        <div class="qty-controls">
          <button class="qty-btn" onclick="updateQty('${item.dish_id}', ${item.quantity - 1})">-</button>
          <span>${item.quantity}</span>
          <button class="qty-btn" onclick="updateQty('${item.dish_id}', ${item.quantity + 1})">+</button>
        </div>
      </div>`
    )
    .join('');

  els.cartContainer.innerHTML = `
    <div class="muted" style="margin-bottom:6px;">From <strong>${escapeHtml(cart.restaurant?.name || '')}</strong> • ETA ~${cart.estimated_eta_minutes} mins</div>
    ${itemsHtml}
    <div class="cart-summary">
      <div class="cart-row"><span>Subtotal</span><span>₹${cart.subtotal}</span></div>
      <div class="cart-row"><span>Delivery Fee</span><span>₹${cart.delivery_fee}</span></div>
      <div class="cart-row cart-total"><span>Total</span><span>₹${cart.total}</span></div>
    </div>
    <button class="btn-gradient full-width" style="margin-top:10px;" onclick="confirmOrderFromUi()">Confirm & Place Order</button>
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

window.confirmOrderFromUi = () => {
  sendChatMessage('yes');
};

async function refreshOrders() {
  const res = await fetch('/api/orders', { headers: apiHeaders() });
  const data = await res.json();
  renderOrders(data.orders || []);
}

const STAGES = ['PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED'];

function renderOrders(orders) {
  if (!orders.length) {
    els.ordersContainer.innerHTML = '<p class="muted">No orders placed yet.</p>';
    return;
  }

  els.ordersContainer.innerHTML = orders
    .map((o) => {
      const idx = STAGES.indexOf(o.status);
      const isCancelled = o.status === 'CANCELLED';
      const bars = STAGES.map((_, i) => {
        if (isCancelled) return '<div class="stage-seg"></div>';
        if (o.status === 'DELIVERED' || i < idx) return '<div class="stage-seg done"></div>';
        if (i === idx) return '<div class="stage-seg active"></div>';
        return '<div class="stage-seg"></div>';
      }).join('');

      const pillClass = o.status === 'DELIVERED' ? 'delivered' : isCancelled ? 'cancelled' : '';
      return `
        <div class="order-box">
          <div class="order-head">
            <span>${escapeHtml(o.id)} • ₹${o.total}</span>
            <span class="status-pill ${pillClass}">${o.status}</span>
          </div>
          <div class="muted">${escapeHtml(o.restaurant_name)} • ETA ${o.estimated_eta_minutes}m</div>
          <div class="stages-bar">${bars}</div>
          ${
            o.status !== 'DELIVERED' && !isCancelled
              ? `<div class="grid-2">
                  <button class="btn-outline" style="padding:4px 8px;font-size:11px;" onclick="advanceOrder('${o.id}')">Advance Stage</button>
                  <button class="btn-outline" style="padding:4px 8px;font-size:11px;color:#f87171;" onclick="cancelOrderUi('${o.id}')">Cancel</button>
                </div>`
              : ''
          }
        </div>`;
    })
    .join('');
}

window.advanceOrder = async (orderId) => {
  await fetch(`/api/orders/${orderId}/advance`, { method: 'POST', headers: apiHeaders() });
  refreshOrders();
};

window.cancelOrderUi = async (orderId) => {
  await fetch(`/api/orders/${orderId}/cancel`, { method: 'POST', headers: apiHeaders() });
  refreshOrders();
};

function connectOrderStream() {
  if (state.orderEventSource) {
    state.orderEventSource.close();
  }
  const es = new EventSource(`/api/orders/stream?user_id=${encodeURIComponent(state.currentUserId)}`);
  es.onmessage = () => refreshOrders();
  state.orderEventSource = es;
}

function appendUserMessage(text) {
  const div = document.createElement('div');
  div.className = 'msg user';
  div.innerHTML = `<div class="msg-bubble">${escapeHtml(text)}</div>`;
  els.chatMessages.appendChild(div);
  els.chatMessages.scrollTop = els.chatMessages.scrollHeight;
}

function createAssistantTurnEl() {
  const wrap = document.createElement('div');
  wrap.className = 'msg assistant';

  const toolsWrap = document.createElement('div');
  toolsWrap.className = 'tool-calls-wrap';

  const bubble = document.createElement('div');
  bubble.className = 'msg-bubble';
  bubble.textContent = 'Thinking...';

  wrap.appendChild(toolsWrap);
  wrap.appendChild(bubble);
  els.chatMessages.appendChild(wrap);
  els.chatMessages.scrollTop = els.chatMessages.scrollHeight;

  return { wrap, toolsWrap, bubble, toolCards: new Map() };
}

async function sendChatMessage(text) {
  const trimmed = text.trim();
  if (!trimmed) return;

  els.sendBtn.disabled = true;
  appendUserMessage(trimmed);
  state.messages.push({ role: 'user', content: trimmed });

  const turnEl = createAssistantTurnEl();
  let fullReply = '';

  const llmConfig = {};
  if (els.llmKeyInput.value.trim()) {
    llmConfig.apiKey = els.llmKeyInput.value.trim();
    llmConfig.model = els.llmModelInput.value.trim() || 'gpt-4o-mini';
    llmConfig.baseUrl = els.llmBaseUrlInput.value.trim() || 'https://api.openai.com/v1';
  }

  try {
    const resp = await fetch('/api/chat', {
      method: 'POST',
      headers: apiHeaders(),
      body: JSON.stringify({ messages: state.messages, llmConfig })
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
          card.innerHTML = `
            <div class="tool-call-header">
              <span class="tool-name">✓ ${escapeHtml(evt.name)}</span>
              <span class="tool-status pending">running...</span>
            </div>
            <details>
              <summary class="muted" style="margin-top:4px;cursor:pointer;">Inspect args &amp; result</summary>
              <pre class="tool-json">${escapeHtml(JSON.stringify(evt.args || {}, null, 2))}</pre>
            </details>
          `;
          turnEl.toolsWrap.appendChild(card);
          turnEl.toolCards.set(evt.id, card);
        } else if (evt.type === 'tool_result') {
          const card = turnEl.toolCards.get(evt.id);
          if (card) {
            const status = card.querySelector('.tool-status');
            status.classList.remove('pending');
            status.textContent = `done (${evt.durationMs}ms)`;
            const pre = card.querySelector('.tool-json');
            pre.textContent = `ARGS:\n${JSON.stringify(evt.args || {}, null, 2)}\n\nRESULT:\n${JSON.stringify(evt.result, null, 2)}`;
          }
        } else if (evt.type === 'token') {
          fullReply += evt.text;
          turnEl.bubble.innerHTML = formatSimpleMarkdown(fullReply);
        } else if (evt.type === 'cart') {
          renderCart(evt.cart);
        } else if (evt.type === 'group') {
          showGroupBanner(evt.group);
        } else if (evt.type === 'order') {
          refreshOrders();
          loadRecommendations();
        } else if (evt.type === 'done') {
          if (!fullReply && evt.reply) {
            fullReply = evt.reply;
            turnEl.bubble.innerHTML = formatSimpleMarkdown(fullReply);
          }
          state.messages.push({ role: 'assistant', content: fullReply });
          speakText(fullReply);
        } else if (evt.type === 'error') {
          turnEl.bubble.textContent = `Error: ${evt.error}`;
        }

        els.chatMessages.scrollTop = els.chatMessages.scrollHeight;
      }
    }
  } catch (err) {
    turnEl.bubble.textContent = `Connection error: ${err.message}`;
  } finally {
    els.sendBtn.disabled = false;
    refreshCart();
    refreshOrders();
  }
}

// Voice Input (Web Speech API)
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let recognition = null;
if (SpeechRecognition) {
  recognition = new SpeechRecognition();
  recognition.lang = 'en-IN';
  recognition.interimResults = false;

  recognition.onresult = (event) => {
    const transcript = event.results[0][0].transcript;
    els.chatInput.value = transcript;
    sendChatMessage(transcript);
  };
  recognition.onend = () => {
    state.isListening = false;
    els.micBtn.classList.remove('listening');
  };
  recognition.onerror = () => {
    state.isListening = false;
    els.micBtn.classList.remove('listening');
  };
}

els.micBtn.addEventListener('click', () => {
  if (!recognition) {
    alert('Voice input requires Chrome or Edge (Web Speech API).');
    return;
  }
  if (state.isListening) {
    recognition.stop();
  } else {
    state.isListening = true;
    els.micBtn.classList.add('listening');
    recognition.start();
  }
});

els.voiceOutToggle.addEventListener('click', () => {
  state.voiceOutEnabled = !state.voiceOutEnabled;
  els.voiceOutToggle.textContent = `🔊 Voice Out: ${state.voiceOutEnabled ? 'ON' : 'OFF'}`;
  if (!state.voiceOutEnabled && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
});

// Auth handlers
els.toggleAuthBtn.addEventListener('click', () => {
  els.authBox.classList.toggle('hidden');
});

async function handleAuth(endpoint) {
  const email = els.authEmail.value.trim();
  const password = els.authPassword.value;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email,
      password,
      city: els.citySelect.value,
      diet: els.dietSelect.value
    })
  });
  const data = await res.json();
  if (!data.ok) {
    els.authMsg.textContent = data.error;
    return;
  }
  els.authMsg.textContent = `Signed in as ${data.user.email}`;
  state.currentUserId = data.user.id;
  await loadUsers();
  refreshCart();
  refreshOrders();
  connectOrderStream();
}

els.loginBtn.addEventListener('click', () => handleAuth('/api/auth/login'));
els.signupBtn.addEventListener('click', () => handleAuth('/api/auth/signup'));

async function loadRecommendations() {
  const weather = els.weatherSelect?.value || 'pleasant';
  try {
    const res = await fetch(`/api/recommendations?weather=${encodeURIComponent(weather)}`, { headers: apiHeaders() });
    const data = await res.json();
    const usualHtml = data.usual
      ? `<div style="padding:6px 8px;background:rgba(16,185,129,0.1);border-radius:6px;margin-bottom:8px;font-size:12px;">⭐ <strong>Your usual:</strong> ${escapeHtml(data.usual.dish_name)} (${data.usual.times_ordered}x)</div>`
      : '';
    const picksHtml = (data.suggestions || []).slice(0, 3).map((d) =>
      `<div style="display:flex;justify-content:space-between;align-items:center;padding:5px 0;border-bottom:1px solid var(--border);font-size:12px;">
        <div><strong>${escapeHtml(d.name)}</strong><div class="muted" style="font-size:11px;">₹${d.price} · ${d.eta_minutes}m</div></div>
        <button class="btn-outline" style="padding:2px 7px;font-size:11px;" onclick="sendChatMessage('order ${escapeHtml(d.name).replace(/'/g, '')}')">Order</button>
      </div>`
    ).join('');
    els.recsContainer.innerHTML = `<div class="muted" style="margin-bottom:6px;font-size:11px;">${escapeHtml(data.reason)}</div>${usualHtml}${picksHtml}`;
  } catch {
    els.recsContainer.textContent = 'Unavailable';
  }
}

function showGroupBanner(group) {
  if (!group?.code) return;
  const url = `${window.location.origin}/group/${group.code}`;
  els.groupLinkBanner.classList.remove('hidden');
  els.groupLinkBanner.innerHTML = `<strong>Group Link Ready!</strong> <a href="${url}" target="_blank" style="color:var(--accent);">${escapeHtml(group.code)}</a> — <span style="cursor:pointer;text-decoration:underline;" onclick="navigator.clipboard.writeText('${url}')">Copy URL</span>`;
}

// Navigation & Chat bindings
els.openGenieNavBtn.addEventListener('click', openGenieWorkspace);
els.openGenieHeroBtn.addEventListener('click', openGenieWorkspace);
els.backToLandingBtn.addEventListener('click', showLandingView);

els.chatForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const val = els.chatInput.value;
  els.chatInput.value = '';
  sendChatMessage(val);
});

document.querySelectorAll('.chip').forEach((btn) => {
  btn.addEventListener('click', () => sendChatMessage(btn.dataset.prompt));
});

els.groupOrderBtn?.addEventListener('click', async () => {
  const res = await fetch('/api/groups', { method: 'POST', headers: apiHeaders(), body: JSON.stringify({}) });
  const data = await res.json();
  if (data.ok) showGroupBanner(data.group);
});

els.weatherSelect?.addEventListener('change', loadRecommendations);

els.userSelect.addEventListener('change', () => {
  state.currentUserId = els.userSelect.value;
  state.messages = [];
  syncUserFields();
  refreshCart();
  refreshOrders();
  loadRecommendations();
  connectOrderStream();
});

els.saveProfileBtn.addEventListener('click', saveProfile);

els.clearCartBtn.addEventListener('click', async () => {
  await fetch('/api/cart', { method: 'DELETE', headers: apiHeaders() });
  refreshCart();
});

els.newChatBtn.addEventListener('click', () => {
  state.messages = [];
  els.chatMessages.innerHTML = `
    <div class="msg assistant">
      <div class="msg-bubble">New conversation started. What would you like to order?</div>
    </div>`;
});

els.copyMcpConfigBtn.addEventListener('click', () => {
  const user = state.users.find((u) => u.id === state.currentUserId);
  const cfg = {
    mcpServers: {
      twiggy: {
        url: `${window.location.origin}/mcp`,
        headers: {
          Authorization: `Bearer ${user?.token || 'twiggy-token-demo'}`
        }
      }
    }
  };
  navigator.clipboard.writeText(JSON.stringify(cfg, null, 2));
  els.copyMcpConfigBtn.textContent = 'Copied!';
  setTimeout(() => (els.copyMcpConfigBtn.textContent = 'Copy MCP Client JSON'), 1500);
});

// Init
(async function init() {
  await loadHealth();
  await loadUsers();
  await refreshCart();
  await refreshOrders();
  await loadRecommendations();
  connectOrderStream();
})();
