const INR_RATE = 83.5; // Demo conversion rate; update when needed
const FREE_SHIPPING_THRESHOLD = 500;
const API_BASE = window.location.protocol === "file:" ? "http://localhost:4000" : window.location.origin;
const AMAZON_SEARCH_URL = "https://www.amazon.in/s?k=";
let products = [];
const CHAT_HISTORY_KEY = "homora-chat-history";
const savedChatHistory = loadJSON(CHAT_HISTORY_KEY, []);
let chatHistory = (Array.isArray(savedChatHistory) ? savedChatHistory : [])
  .filter(message =>
    message && ["user", "assistant"].includes(message.role) &&
    typeof message.content === "string" && message.content.length <= 4000
  )
  .map(message => ({
    role: message.role,
    content: message.content,
    recommendations: Array.isArray(message.recommendations) ? message.recommendations : [],
    mode: ["ai", "error"].includes(message.mode) ? message.mode : "demo"
  }))
  .slice(-40);
let chatSending = false;

const state = {
  filter: "All",
  sort: "featured",
  search: "",
  cart: loadJSON("homora-cart", []),
  favorites: loadJSON("homora-favorites", [])
};

function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveCart() {
  localStorage.setItem("homora-cart", JSON.stringify(state.cart));
}

function saveFavorites() {
  localStorage.setItem("homora-favorites", JSON.stringify(state.favorites));
}

function formatPrice(price) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0
  }).format(price * INR_RATE);
}

function getAuthToken() {
  return localStorage.getItem("homora-token");
}

function getAuthHeaders() {
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${getAuthToken() || ""}`
  };
}

let toastTimer;
function showToast(message) {
  const toast = document.querySelector("#toast");
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.remove("show");
  }, 3000);
}

function goToOfficialStore(productId) {
  const product = products.find(p => p.id === productId);
  if (!product) {
    showToast("Product not found");
    return;
  }
  const url = AMAZON_SEARCH_URL + encodeURIComponent(product.name);
  window.open(url, "_blank", "noopener,noreferrer");
}

function getFilteredProducts() {
  const query = state.search.trim().toLowerCase();
  const list = products.filter(product => {
    const matchesCategory = state.filter === "All" || product.category === state.filter;
    const matchesSearch =
      !query ||
      product.name.toLowerCase().includes(query) ||
      product.category.toLowerCase().includes(query) ||
      product.material.toLowerCase().includes(query);
    return matchesCategory && matchesSearch;
  });

  if (state.sort === "low") {
    list.sort((a, b) => a.price - b.price);
  } else if (state.sort === "high") {
    list.sort((a, b) => b.price - a.price);
  } else if (state.sort === "name") {
    list.sort((a, b) => a.name.localeCompare(b.name));
  }

  return list;
}

function renderProducts() {
  const grid = document.querySelector("#productGrid");
  const emptyState = document.querySelector("#emptyState");
  if (!grid || !emptyState) return;

  const items = getFilteredProducts();
  if (products.length === 0) {
    emptyState.textContent = "The collection is unavailable right now. Please refresh to try again.";
    emptyState.hidden = false;
    grid.innerHTML = "";
    return;
  }
  emptyState.textContent = "No pieces found. Try another category.";
  emptyState.hidden = items.length > 0;

  grid.innerHTML = items
    .map(product => {
      const isFav = state.favorites.includes(product.id);
      return `
        <article class="product-card" data-product-id="${product.id}">
          <div class="product-image-wrap">
            <img class="product-image" src="${product.image}" alt="${product.name}" loading="lazy" />
            ${product.badge ? `<span class="product-badge">${product.badge}</span>` : ""}
            <button
              class="favorite-button ${isFav ? "active" : ""}"
              type="button"
              data-fav-id="${product.id}"
              aria-label="${isFav ? "Remove from favorites" : "Save to favorites"}"
              aria-pressed="${isFav}"
            >${isFav ? "♥" : "♡"}</button>
            <button class="quick-add" type="button" data-add-id="${product.id}">Add to bag +</button>
          </div>
          <div class="product-info">
            <div class="product-name-row">
              <h3 class="product-name">${product.name}</h3>
              <span class="product-price">${formatPrice(product.price)}</span>
            </div>
            <div class="product-meta">
              <span>${product.material}</span>
              <span class="product-rating">★ ${product.rating} (${product.reviews})</span>
            </div>
          </div>
        </article>
      `;
    })
    .join("");
}

function addToCart(productId, quantity = 1) {
  const product = products.find(p => p.id === productId);
  if (!product) return;

  const existing = state.cart.find(item => item.id === productId);
  if (existing) {
    existing.quantity = Math.min(20, existing.quantity + quantity);
  } else {
    state.cart.push({ id: productId, quantity });
  }

  saveCart();
  renderCart();
  showToast(`${product.name} added to your bag`);
}

function updateCartQuantity(productId, delta) {
  const item = state.cart.find(entry => entry.id === productId);
  if (!item) return;

  item.quantity += delta;
  if (item.quantity <= 0) {
    state.cart = state.cart.filter(entry => entry.id !== productId);
  } else if (item.quantity > 20) {
    item.quantity = 20;
  }

  saveCart();
  renderCart();
}

function removeFromCart(productId) {
  state.cart = state.cart.filter(entry => entry.id !== productId);
  saveCart();
  renderCart();
}

function getCartSubtotal() {
  return state.cart.reduce((sum, item) => {
    const product = products.find(p => p.id === item.id);
    return sum + (product ? product.price * item.quantity : 0);
  }, 0);
}

function renderCart() {
  const totalCount = state.cart.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal = getCartSubtotal();

  const cartCount = document.querySelector("#cartCount");
  const drawerItemCount = document.querySelector("#drawerItemCount");
  const cartItems = document.querySelector("#cartItems");
  const cartEmpty = document.querySelector("#cartEmpty");
  const cartFooter = document.querySelector("#cartFooter");
  const shippingNote = document.querySelector("#shippingNote");
  const cartSubtotal = document.querySelector("#cartSubtotal");

  if (cartCount) cartCount.textContent = String(totalCount);
  if (drawerItemCount) drawerItemCount.textContent = `(${totalCount})`;

  if (!cartItems || !cartEmpty || !cartFooter) return;

  if (state.cart.length === 0) {
    cartItems.innerHTML = "";
    cartEmpty.hidden = false;
    cartFooter.hidden = true;
    return;
  }

  cartEmpty.hidden = true;
  cartFooter.hidden = false;

  if (shippingNote) {
    const remaining = FREE_SHIPPING_THRESHOLD - subtotal;
    shippingNote.textContent =
      remaining <= 0
        ? "You unlocked complimentary white-glove delivery."
        : `Add ${formatPrice(remaining)} more for complimentary delivery.`;
  }

  if (cartSubtotal) {
    cartSubtotal.textContent = formatPrice(subtotal);
  }

  cartItems.innerHTML = state.cart
    .map(item => {
      const product = products.find(p => p.id === item.id);
      if (!product) return "";
      return `
        <div class="cart-item" data-cart-id="${product.id}">
          <img src="${product.image}" alt="${product.name}" />
          <div class="cart-item-info">
            <h3>${product.name}</h3>
            <p>${product.material}</p>
            <div class="quantity-control">
              <button type="button" data-qty-delta="-1" data-qty-id="${product.id}" aria-label="Decrease quantity">−</button>
              <span>${item.quantity}</span>
              <button type="button" data-qty-delta="1" data-qty-id="${product.id}" aria-label="Increase quantity">+</button>
            </div>
          </div>
          <div>
            <span class="cart-item-price">${formatPrice(product.price * item.quantity)}</span>
            <button class="remove-item" type="button" data-remove-id="${product.id}">Remove</button>
          </div>
        </div>
      `;
    })
    .join("");
}

function openCartDrawer() {
  document.querySelector("#cartDrawer")?.classList.add("open");
  document.querySelector("#cartDrawer")?.setAttribute("aria-hidden", "false");
  document.querySelector("#drawerBackdrop")?.classList.add("open");
}

function closeCartDrawer() {
  document.querySelector("#cartDrawer")?.classList.remove("open");
  document.querySelector("#cartDrawer")?.setAttribute("aria-hidden", "true");
  document.querySelector("#drawerBackdrop")?.classList.remove("open");
}

function openProductModal(productId) {
  const product = products.find(p => p.id === productId);
  const modal = document.querySelector("#productModal");
  const content = document.querySelector("#modalContent");
  if (!product || !modal || !content) return;

  content.innerHTML = `
    <img src="${product.image}" alt="${product.name}" />
    <div class="modal-details">
      <p class="eyebrow">${product.category}</p>
      <h2>${product.name}</h2>
      <p class="modal-price">${formatPrice(product.price)}</p>
      <p>${product.description}</p>
      <div class="product-meta">
        <span>${product.material}</span>
        <span class="product-rating">★ ${product.rating} (${product.reviews} reviews)</span>
      </div>
      <button class="button button-dark" type="button" data-modal-add="${product.id}">Add to bag <span>+</span></button>
      <button class="continue-link" type="button" data-modal-buy="${product.id}">Find on official store ↗</button>
    </div>
  `;

  modal.showModal();
}

function renderCheckoutSummary() {
  const checkoutItems = document.querySelector("#checkoutItems");
  const checkoutSubtotal = document.querySelector("#checkoutSubtotal");
  const checkoutDelivery = document.querySelector("#checkoutDelivery");
  const checkoutTotal = document.querySelector("#checkoutTotal");

  const subtotal = getCartSubtotal();
  const delivery = subtotal >= FREE_SHIPPING_THRESHOLD || subtotal === 0 ? 0 : 45;

  if (checkoutItems) {
    checkoutItems.innerHTML = state.cart
      .map(item => {
        const product = products.find(p => p.id === item.id);
        if (!product) return "";
        return `
          <div class="checkout-item">
            <span>${product.name} × ${item.quantity}</span>
            <strong>${formatPrice(product.price * item.quantity)}</strong>
          </div>
        `;
      })
      .join("");
  }

  if (checkoutSubtotal) checkoutSubtotal.textContent = formatPrice(subtotal);
  if (checkoutDelivery) checkoutDelivery.textContent = delivery === 0 ? "Free" : formatPrice(delivery);
  if (checkoutTotal) checkoutTotal.textContent = formatPrice(subtotal + delivery);
}

async function loadProducts() {
  const emptyState = document.querySelector("#emptyState");
  if (emptyState) {
    emptyState.textContent = "Loading the HOMORA collection…";
    emptyState.hidden = false;
  }

  try {
    const response = await fetch(`${API_BASE}/api/products`);
    const result = await response.json();
    if (!response.ok || !Array.isArray(result.products)) {
      throw new Error(result.message || "Unable to load products");
    }
    products = result.products;
    renderProducts();
    renderCart();
  } catch (error) {
    console.error("HOMORA product catalogue could not be loaded:", error);
    if (emptyState) {
      emptyState.textContent = "The collection is unavailable right now. Please refresh to try again.";
      emptyState.hidden = false;
    }
    showToast("Unable to load the HOMORA collection");
  }
}

function saveChatHistory() {
  try {
    localStorage.setItem(CHAT_HISTORY_KEY, JSON.stringify(chatHistory.slice(-40)));
  } catch (error) {
    console.error("HOMORA chat history could not be saved:", error);
  }
}

function renderChatMessage(message) {
  const article = document.createElement("article");
  article.className = `chat-message ${message.role}`;

  if (message.role === "assistant" && message.mode !== "welcome") {
    const label = document.createElement("span");
    label.className = "chat-message-label";
    label.textContent = message.mode === "ai" ? "HOMORA · AI" : message.mode === "error" ? "HOMORA support" : "HOMORA · DEMO";
    article.append(label);
  }

  const text = document.createElement("p");
  text.textContent = message.content;
  article.append(text);

  const recommendations = (message.recommendations || [])
    .map(id => products.find(product => product.id === id))
    .filter(Boolean);

  if (recommendations.length > 0) {
    const list = document.createElement("div");
    list.className = "chat-product-list";
    recommendations.forEach(product => {
      const card = document.createElement("article");
      card.className = "chat-product-card";

      const image = document.createElement("img");
      image.src = product.image;
      image.alt = product.name;
      image.loading = "lazy";

      const details = document.createElement("div");
      const name = document.createElement("h3");
      name.className = "chat-product-name";
      name.textContent = product.name;
      const meta = document.createElement("p");
      meta.className = "chat-product-meta";
      meta.textContent = `${formatPrice(product.price)} · ${product.availability}`;
      const actions = document.createElement("div");
      actions.className = "chat-product-actions";

      const addButton = document.createElement("button");
      addButton.type = "button";
      addButton.dataset.chatAdd = product.id;
      addButton.textContent = "Add to bag";
      const viewButton = document.createElement("button");
      viewButton.type = "button";
      viewButton.dataset.chatView = product.id;
      viewButton.textContent = "View details";
      actions.append(addButton, viewButton);
      details.append(name, meta, actions);
      card.append(image, details);
      list.append(card);
    });
    article.append(list);
  }

  return article;
}

function renderChatHistory() {
  const messages = document.querySelector("#chatMessages");
  const quickReplies = document.querySelector("#chatQuickReplies");
  if (!messages) return;

  messages.replaceChildren();
  messages.append(renderChatMessage({
    role: "assistant",
    content: "Welcome to HOMORA! How can I help you today?",
    mode: "welcome"
  }));
  chatHistory.forEach(message => messages.append(renderChatMessage(message)));
  if (quickReplies) quickReplies.hidden = chatHistory.length > 0;
  messages.scrollTop = messages.scrollHeight;
}

function appendChatMessage(role, content, recommendations = [], mode = "demo") {
  const message = {
    role,
    content,
    recommendations: recommendations.map(product => product.id),
    mode
  };
  chatHistory = [...chatHistory, message].slice(-40);
  saveChatHistory();

  const messages = document.querySelector("#chatMessages");
  const quickReplies = document.querySelector("#chatQuickReplies");
  if (messages) {
    messages.append(renderChatMessage(message));
    messages.scrollTop = messages.scrollHeight;
  }
  if (quickReplies) quickReplies.hidden = true;
}

async function updateChatMode() {
  const mode = document.querySelector("#chatMode");
  if (!mode) return;
  try {
    const response = await fetch(`${API_BASE}/api/status`);
    const result = await response.json();
    if (!response.ok) throw new Error(result.message || "Support status unavailable");
    mode.textContent = result.aiConfigured ? "AI-powered support" : "Demo mode · AI not configured";
  } catch (error) {
    console.error("HOMORA support status could not be loaded:", error);
    mode.textContent = "Support connection unavailable";
  }
}

async function sendChatMessage(rawMessage) {
  const input = document.querySelector("#chatInput");
  const sendButton = document.querySelector("#chatSend");
  const typing = document.querySelector("#chatTyping");
  const message = String(rawMessage || "").trim();
  if (!message || chatSending) return;

  const startedAt = Date.now();
  chatSending = true;
  if (input) input.value = "";
  if (input) input.disabled = true;
  if (sendButton) sendButton.disabled = true;
  appendChatMessage("user", message);
  if (typing) typing.hidden = false;

  try {
    const response = await fetch(`${API_BASE}/api/chat`, {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify({
        message,
        history: chatHistory.slice(0, -1).slice(-8).map(entry => ({
          role: entry.role,
          content: entry.content
        })),
        cart: state.cart.map(item => ({ id: item.id, quantity: item.quantity }))
      })
    });
    const result = await response.json();
    if (!response.ok || !result.success || typeof result.reply !== "string") {
      throw new Error(result.message || "Unable to send your message");
    }
    appendChatMessage("assistant", result.reply, result.recommendations || [], result.mode);
  } catch (error) {
    console.error("HOMORA chat request failed:", error);
    const errorMessage = error instanceof TypeError
      ? "I couldn’t reach HOMORA support just now. Please check your connection and try again."
      : `I couldn’t send that: ${error.message || "Please try again in a moment."}`;
    appendChatMessage("assistant", errorMessage, [], "error");
  } finally {
    const typingDelay = 300 - (Date.now() - startedAt);
    if (typingDelay > 0) {
      await new Promise(resolve => setTimeout(resolve, typingDelay));
    }
    chatSending = false;
    if (typing) typing.hidden = true;
    if (input) {
      input.disabled = false;
      input.focus();
    }
    if (sendButton) sendButton.disabled = false;
  }
}

function resetChatHistory() {
  chatHistory = [];
  localStorage.removeItem(CHAT_HISTORY_KEY);
  renderChatHistory();
}

function setupChatListeners() {
  const panel = document.querySelector("#chatPanel");
  const launcher = document.querySelector("#chatToggle");
  const minimize = document.querySelector("#chatMinimize");

  launcher?.addEventListener("click", () => {
    if (!panel) return;
    panel.hidden = false;
    panel.classList.remove("minimized");
    minimize?.setAttribute("aria-expanded", "true");
    minimize?.setAttribute("aria-label", "Minimize chat");
    launcher.setAttribute("aria-expanded", "true");
    requestAnimationFrame(() => panel.classList.add("is-open"));
    document.querySelector("#chatInput")?.focus();
    updateChatMode();
  });

  document.querySelector("#chatClose")?.addEventListener("click", () => {
    panel?.classList.remove("is-open");
    if (panel) panel.hidden = true;
    launcher?.setAttribute("aria-expanded", "false");
  });

  minimize?.addEventListener("click", () => {
    const minimized = panel?.classList.toggle("minimized");
    minimize.setAttribute("aria-expanded", String(!minimized));
    minimize.setAttribute("aria-label", minimized ? "Restore chat" : "Minimize chat");
  });

  document.querySelector("#chatForm")?.addEventListener("submit", event => {
    event.preventDefault();
    sendChatMessage(document.querySelector("#chatInput")?.value);
  });

  document.querySelector("#chatQuickReplies")?.addEventListener("click", event => {
    const button = event.target.closest("[data-chat-prompt]");
    if (button) sendChatMessage(button.dataset.chatPrompt);
  });

  document.querySelector("#chatMessages")?.addEventListener("click", event => {
    const addButton = event.target.closest("[data-chat-add]");
    if (addButton) {
      addToCart(addButton.dataset.chatAdd);
      return;
    }
    const viewButton = event.target.closest("[data-chat-view]");
    if (viewButton) openProductModal(viewButton.dataset.chatView);
  });
}

function openCheckout() {
  if (state.cart.length === 0) {
    showToast("Your bag is empty");
    return;
  }

  const token = getAuthToken();
  if (!token) {
    showToast("Please create an account before ordering.");
    closeCartDrawer();
    document.querySelector("#accountModal")?.showModal();
    return;
  }

  const user = loadJSON("homora-user", null);
  const checkoutForm = document.querySelector("#checkoutForm");
  if (user && checkoutForm) {
    if (!checkoutForm.elements.name.value) checkoutForm.elements.name.value = user.name || "";
    if (!checkoutForm.elements.email.value) checkoutForm.elements.email.value = user.email || "";
  }

  closeCartDrawer();
  renderCheckoutSummary();
  document.querySelector("#checkoutModal")?.showModal();
}

function hideAccountPasswords() {
  document.querySelectorAll(".password-control").forEach(control => {
    const input = control.querySelector("input");
    const toggle = control.querySelector(".password-toggle");
    if (input) input.type = "password";
    if (toggle) {
      toggle.textContent = "Show";
      toggle.setAttribute("aria-pressed", "false");
    }
  });
}

function setupEventListeners() {
  setupChatListeners();

  const menuToggle = document.querySelector("#menuToggle");
  const mainNav = document.querySelector("#mainNav");
  menuToggle?.addEventListener("click", () => {
    const open = mainNav?.classList.toggle("open");
    menuToggle.setAttribute("aria-expanded", String(Boolean(open)));
  });

  document.querySelectorAll(".filter-button").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".filter-button").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      state.filter = btn.dataset.filter || "All";
      renderProducts();
    });
  });

  document.querySelectorAll("[data-category]").forEach(card => {
    card.addEventListener("click", () => {
      const cat = card.dataset.category || "All";
      state.filter = cat;
      document.querySelectorAll(".filter-button").forEach(b => {
        b.classList.toggle("active", b.dataset.filter === cat);
      });
      renderProducts();
    });
  });

  document.querySelector("#viewAll")?.addEventListener("click", () => {
    state.filter = "All";
    state.search = "";
    const searchInput = document.querySelector("#searchInput");
    if (searchInput) searchInput.value = "";
    document.querySelectorAll(".filter-button").forEach(b => {
      b.classList.toggle("active", b.dataset.filter === "All");
    });
    renderProducts();
  });

  document.querySelector("#sortProducts")?.addEventListener("change", event => {
    state.sort = event.target.value;
    renderProducts();
  });

  const searchPanel = document.querySelector("#searchPanel");
  const searchInput = document.querySelector("#searchInput");
  document.querySelector("#searchToggle")?.addEventListener("click", () => {
    const isOpen = searchPanel?.classList.toggle("open");
    searchPanel?.setAttribute("aria-hidden", String(!isOpen));
    if (isOpen) searchInput?.focus();
  });

  document.querySelector("#closeSearch")?.addEventListener("click", () => {
    searchPanel?.classList.remove("open");
    searchPanel?.setAttribute("aria-hidden", "true");
  });

  searchInput?.addEventListener("input", event => {
    state.search = event.target.value;
    renderProducts();
  });

  document.querySelector("#productGrid")?.addEventListener("click", event => {
    const favBtn = event.target.closest("[data-fav-id]");
    if (favBtn) {
      const id = favBtn.dataset.favId;
      if (state.favorites.includes(id)) {
        state.favorites = state.favorites.filter(f => f !== id);
        showToast("Removed from favorites");
      } else {
        state.favorites.push(id);
        showToast("Saved to favorites");
      }
      saveFavorites();
      renderProducts();
      return;
    }

    const addBtn = event.target.closest("[data-add-id]");
    if (addBtn) {
      addToCart(addBtn.dataset.addId);
      return;
    }

    const card = event.target.closest("[data-product-id]");
    if (card) {
      openProductModal(card.dataset.productId);
    }
  });

  const productModal = document.querySelector("#productModal");
  document.querySelector("#closeModal")?.addEventListener("click", () => productModal?.close());
  productModal?.addEventListener("click", event => {
    const addBtn = event.target.closest("[data-modal-add]");
    if (addBtn) {
      addToCart(addBtn.dataset.modalAdd);
      productModal.close();
      openCartDrawer();
      return;
    }

    const buyBtn = event.target.closest("[data-modal-buy]");
    if (buyBtn) {
      const productId = buyBtn.dataset.modalBuy;
      productModal.close();
      goToOfficialStore(productId);
    }
  });

  document.querySelector("#cartToggle")?.addEventListener("click", openCartDrawer);
  document.querySelector("#closeCart")?.addEventListener("click", closeCartDrawer);
  document.querySelector("#drawerBackdrop")?.addEventListener("click", closeCartDrawer);
  document.querySelector("#continueShopping")?.addEventListener("click", closeCartDrawer);
  document.querySelector("#continueShoppingBottom")?.addEventListener("click", closeCartDrawer);
  document.querySelector("#checkoutButton")?.addEventListener("click", openCheckout);

  document.querySelector("#cartItems")?.addEventListener("click", event => {
    const qtyBtn = event.target.closest("[data-qty-id]");
    if (qtyBtn) {
      updateCartQuantity(qtyBtn.dataset.qtyId, Number(qtyBtn.dataset.qtyDelta));
      return;
    }
    const removeBtn = event.target.closest("[data-remove-id]");
    if (removeBtn) {
      removeFromCart(removeBtn.dataset.removeId);
    }
  });

  const accountModal = document.querySelector("#accountModal");
  const accountForm = document.querySelector("#accountForm");
  const accountMessage = document.querySelector("#accountMessage");


document.querySelector("#accountButton")?.addEventListener("click", async () => {
  const token = getAuthToken();

  if (!token) {
    accountModal?.showModal();
    return;
  }

  try {
    const response = await fetch(`${API_BASE}/api/me`, {
      headers: getAuthHeaders()
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.message || "Unable to load profile");
    }

    const user = result.user;

    document.querySelector("#profileName").textContent = user.name || "-";
    document.querySelector("#profilePhone").textContent = user.phone || "-";
    document.querySelector("#profileEmail").textContent = user.email || "-";
    document.querySelector("#profileDob").textContent = user.dateOfBirth || "-";
    document.querySelector("#profileGender").textContent = user.gender || "-";
    document.querySelector("#profileAddress").textContent = user.address || "-";
    document.querySelector("#profileCity").textContent = user.city || "-";
    document.querySelector("#profileState").textContent = user.state || "-";

    document.querySelector("#profileModal")?.showModal();

  } catch (error) {
    showToast(error.message);
  }
});

document.querySelector("#closeProfile")?.addEventListener("click", () => {
  document.querySelector("#profileModal")?.close();
});

document.querySelector("#profileLogout")?.addEventListener("click", async () => {
  try {
    await fetch(`${API_BASE}/api/logout`, {
      method: "POST",
      headers: getAuthHeaders()
    });
  } catch (error) {
    console.error(error);
  }

  localStorage.removeItem("homora-token");
  localStorage.removeItem("homora-user");
  resetChatHistory();

  document.querySelector("#profileModal")?.close();
  showToast("Logged out successfully");
});


  document.querySelector("#closeAccount")?.addEventListener("click", () => {
    hideAccountPasswords();
    accountModal?.close();
  });

  document.querySelectorAll(".password-toggle").forEach(toggle => {
    toggle.addEventListener("click", () => {
      const input = toggle.previousElementSibling;
      if (!input) return;
      const isPassword = input.type === "password";
      input.type = isPassword ? "text" : "password";
      toggle.textContent = isPassword ? "Hide" : "Show";
      toggle.setAttribute("aria-pressed", String(isPassword));
    });
  });

  accountForm?.addEventListener("submit", async event => {
    event.preventDefault();
    if (accountMessage) accountMessage.textContent = "";

    const formData = new FormData(accountForm);
    console.log("HOMORA FORM CHECK:", {
  name: !!formData.get("name"),
  email: !!formData.get("email"),
  phone: !!formData.get("phone"),
  dateOfBirth: !!formData.get("dateOfBirth"),
  gender: !!formData.get("gender"),
  address: !!formData.get("address"),
  city: !!formData.get("city"),
  state: !!formData.get("state")
});
    const password = String(formData.get("password") || "");
    const confirmPassword = String(formData.get("confirmPassword") || "");

    if (password !== confirmPassword) {
      if (accountMessage) accountMessage.textContent = "Passwords do not match.";
      return;
    }

    try {
      const response = await fetch(`${API_BASE}/api/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
  name: formData.get("name"),
  email: formData.get("email"),
  password: password,
  phone: formData.get("phone"),
  dateOfBirth: formData.get("dateOfBirth"),
  gender: formData.get("gender"),
  address: formData.get("address"),
  city: formData.get("city"),
  state: formData.get("state")
})
      });

      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.message || "Account creation failed");
      }

      localStorage.setItem("homora-token", result.token);
      localStorage.setItem("homora-user", JSON.stringify(result.user));

      accountForm.reset();
      hideAccountPasswords();
      accountModal?.close();
      showToast("Homora account created successfully!");
    } catch (error) {
      if (accountMessage) accountMessage.textContent = error.message;
    }
  });

  const checkoutModal = document.querySelector("#checkoutModal");
  const checkoutForm = document.querySelector("#checkoutForm");
  const cardFields = document.querySelector("#cardFields");

  document.querySelector("#closeCheckout")?.addEventListener("click", () => {
    checkoutModal?.close();
  });

  checkoutForm?.querySelectorAll('input[name="payment"]').forEach(radio => {
    radio.addEventListener("change", () => {
      const isCard = radio.value === "Card" && radio.checked;
      if (cardFields) cardFields.hidden = !isCard;
      cardFields?.querySelectorAll("input").forEach(input => {
        input.required = isCard;
      });
    });
  });

  checkoutForm?.addEventListener("submit", async event => {
    event.preventDefault();
    const token = getAuthToken();

    if (!token) {
      showToast("Please create an account before ordering.");
      checkoutModal?.close();
      accountModal?.showModal();
      return;
    }

    try {
      const orderResults = [];

      for (const item of state.cart) {
        const product = products.find(p => p.id === item.id);
        if (!product) continue;

        const response = await fetch(`${API_BASE}/api/orders`, {
          method: "POST",
          headers: getAuthHeaders(),
          body: JSON.stringify({
            productName: product.name,
            priceInr: Number((product.price * INR_RATE).toFixed(2)),
            quantity: item.quantity
          })
        });

        const result = await response.json();
        if (!response.ok) {
          throw new Error(result.message || "Order failed");
        }

        orderResults.push(result.order);
      }

      if (orderResults.length === 0) {
        throw new Error("No valid products in cart");
      }

      const orderNumber = document.querySelector("#orderNumber");
      if (orderNumber) {
        orderNumber.textContent = orderResults.map(order => order.id).join(", ");
      }

      state.cart = [];
      saveCart();
      renderCart();
      checkoutForm.reset();
      checkoutModal?.close();
      document.querySelector("#orderModal")?.showModal();
    } catch (error) {
      showToast(error.message || "Unable to place order");
    }
  });

  document.querySelector("#finishOrder")?.addEventListener("click", () => {
    document.querySelector("#orderModal")?.close();
  });

  document.querySelector("#newsletterForm")?.addEventListener("submit", event => {
    event.preventDefault();
    const emailInput = document.querySelector("#newsletterEmail");
    const msg = document.querySelector("#newsletterMessage");
    if (msg && emailInput) {
      msg.textContent = `Welcome home! We sent your 10% code to ${emailInput.value}.`;
      emailInput.value = "";
    }
  });
}

document.addEventListener("DOMContentLoaded", () => {
  setupEventListeners();
  renderChatHistory();
  updateChatMode();
  loadProducts();
});
