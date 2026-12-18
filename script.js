const INR_RATE = 83.5; // Demo conversion rate; update when needed
const FREE_SHIPPING_THRESHOLD = 500;
const API_BASE = "";
const AMAZON_SEARCH_URL = "https://www.amazon.in/s?k=";

const products = [
  {
    id: "sunday-sofa",
    name: "Sunday Sofa",
    category: "Living",
    price: 1890,
    rating: "4.9",
    reviews: 142,
    material: "Linen & solid oak",
    badge: "Bestseller",
    image:
      "https://images.unsplash.com/photo-1555041469-a586c61ea9bc?auto=format&fit=crop&w=900&q=80",
    description:
      "Deep, feather-soft cushions wrapped in breathable Belgian linen on a solid white oak plinth."
  },
  {
    id: "kora-lounge-chair",
    name: "Kora Lounge Chair",
    category: "Living",
    price: 680,
    rating: "4.8",
    reviews: 89,
    material: "Bouclé & ash",
    badge: "New",
    image:
      "https://images.unsplash.com/photo-1586023492125-27b2c045efd7?auto=format&fit=crop&w=900&q=80",
    description:
      "A low-slung reading chair with curved steam-bent armrests and tactile ivory bouclé upholstery."
  },
  {
    id: "solis-bed-frame",
    name: "Solis Platform Bed",
    category: "Bedroom",
    price: 1450,
    rating: "4.9",
    reviews: 114,
    material: "Solid white oak",
    badge: "Signature",
    image:
      "https://images.unsplash.com/photo-1616486338812-3dadae4b4ace?auto=format&fit=crop&w=900&q=80",
    description:
      "Quiet proportions and softened corners crafted from sustainably harvested white oak."
  },
  {
    id: "nori-nightstand",
    name: "Nori Nightstand",
    category: "Bedroom",
    price: 340,
    rating: "4.7",
    reviews: 63,
    material: "Oiled walnut",
    badge: "",
    image:
      "https://images.unsplash.com/photo-1532372320572-cda25653a26d?auto=format&fit=crop&w=900&q=80",
    description:
      "Compact bedside storage with a soft-close drawer and open shelf for your evening reads."
  },
  {
    id: "maren-dining-table",
    name: "Maren Dining Table",
    category: "Dining",
    price: 1620,
    rating: "4.9",
    reviews: 78,
    material: "Smoked oak",
    badge: "Made to order",
    image:
      "https://images.unsplash.com/photo-1617806118233-18e1de247200?auto=format&fit=crop&w=900&q=80",
    description:
      "Generously proportioned for slow dinners, with softly beveled edges and sturdy turned legs."
  },
  {
    id: "tala-dining-chair",
    name: "Tala Dining Chair",
    category: "Dining",
    price: 295,
    rating: "4.8",
    reviews: 95,
    material: "Oak & woven paper cord",
    badge: "",
    image:
      "https://images.unsplash.com/photo-1592078615290-033ee584e267?auto=format&fit=crop&w=900&q=80",
    description:
      "Ergonomic curved backrest paired with a hand-woven seat that ages gracefully."
  },
  {
    id: "linden-sideboard",
    name: "Linden Sideboard",
    category: "Storage",
    price: 1180,
    rating: "4.8",
    reviews: 54,
    material: "Ash veneer & brass",
    badge: "Limited",
    image:
      "https://images.unsplash.com/photo-1595428774223-ef52624120d2?auto=format&fit=crop&w=900&q=80",
    description:
      "Clean-lined credenza with adjustable interior shelving and subtle brushed brass pulls."
  },
  {
    id: "arlo-bookshelf",
    name: "Arlo Open Shelf",
    category: "Storage",
    price: 760,
    rating: "4.7",
    reviews: 41,
    material: "Natural oak",
    badge: "",
    image:
      "https://images.unsplash.com/photo-1594620302200-9a762244a156?auto=format&fit=crop&w=900&q=80",
    description:
      "Airy five-tier shelving designed to display books, ceramics, and everyday keepsakes."
  }
];

const state = {
  filter: "All",
  sort: "featured",
  search: "",
  cart: normalizeCart(loadJSON("homora-cart", [])),
  favorites: normalizeFavorites(loadJSON("homora-favorites", []))
};

let toastTimer;

function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    showToast("Saved site data could not be read; using a fresh session.");
    return fallback;
  }
}

function normalizeCart(value) {
  if (!Array.isArray(value)) return [];

  const quantities = new Map();
  value.forEach(item => {
    if (!item || !products.some(product => product.id === item.id)) return;
    if (!Number.isInteger(item.quantity) || item.quantity < 1) return;
    quantities.set(item.id, Math.min(20, (quantities.get(item.id) || 0) + item.quantity));
  });

  return Array.from(quantities, ([id, quantity]) => ({ id, quantity }));
}

function normalizeFavorites(value) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter(id => products.some(product => product.id === id)))];
}

function saveJSON(key, value, message) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    showToast(message);
    return false;
  }
}

function saveCart() {
  saveJSON("homora-cart", state.cart, "Your bag could not be saved on this device.");
}

function saveFavorites() {
  saveJSON("homora-favorites", state.favorites, "Favorites could not be saved on this device.");
}

function formatPrice(price) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0
  }).format(price * INR_RATE);
}

function getAuthToken() {
  try {
    return localStorage.getItem("homora-token");
  } catch {
    showToast("Account storage is unavailable in this browser.");
    return null;
  }
}

function saveSession(user, token) {
  try {
    localStorage.setItem("homora-token", token);
    localStorage.setItem("homora-user", JSON.stringify(user));
    return true;
  } catch {
    try {
      localStorage.removeItem("homora-token");
      localStorage.removeItem("homora-user");
    } catch {
      // Storage is unavailable; the session cannot be retained in this browser.
    }
    showToast("Sign-in succeeded, but this browser could not save your session.");
    return false;
  }
}

function clearSession() {
  try {
    localStorage.removeItem("homora-token");
    localStorage.removeItem("homora-user");
  } catch {
    showToast("Could not clear the saved account from this browser.");
  }
}

function getAuthHeaders() {
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${getAuthToken() || ""}`
  };
}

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
  document.body.classList.add("drawer-open");
}

function closeCartDrawer() {
  document.querySelector("#cartDrawer")?.classList.remove("open");
  document.querySelector("#cartDrawer")?.setAttribute("aria-hidden", "true");
  document.querySelector("#drawerBackdrop")?.classList.remove("open");
  document.body.classList.remove("drawer-open");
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
      <button class="continue-link" type="button" data-modal-buy="${product.id}">Find on Amazon India ↗</button>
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
  if (user && typeof user === "object" && checkoutForm) {
    ["name", "email", "phone", "address", "city", "state"].forEach(field => {
      if (!checkoutForm.elements[field].value && user[field]) {
        checkoutForm.elements[field].value = user[field];
      }
    });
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

function showAccountTab(tabName) {
  const registerForm = document.querySelector("#accountForm");
  const loginForm = document.querySelector("#loginForm");
  const isLogin = tabName === "login";

  if (registerForm) registerForm.hidden = isLogin;
  if (loginForm) loginForm.hidden = !isLogin;

  document.querySelectorAll("[data-account-tab]").forEach(tab => {
    const active = tab.dataset.accountTab === tabName;
    tab.classList.toggle("active", active);
    tab.setAttribute("aria-selected", String(active));
  });
}

function showProfile(user) {
  const profileFields = {
    profileName: user.name,
    profilePhone: user.phone,
    profileEmail: user.email,
    profileDob: user.dateOfBirth,
    profileGender: user.gender,
    profileAddress: user.address,
    profileCity: user.city,
    profileState: user.state
  };

  Object.entries(profileFields).forEach(([id, value]) => {
    const field = document.querySelector(`#${id}`);
    if (field) field.textContent = value || "-";
  });

  document.querySelector("#profileModal")?.showModal();
}

function setupEventListeners() {
  const menuToggle = document.querySelector("#menuToggle");
  const mainNav = document.querySelector("#mainNav");
  menuToggle?.addEventListener("click", () => {
    const open = mainNav?.classList.toggle("open");
    menuToggle.setAttribute("aria-expanded", String(Boolean(open)));
    menuToggle.setAttribute("aria-label", open ? "Close navigation" : "Open navigation");
  });
  mainNav?.querySelectorAll("a").forEach(link => {
    link.addEventListener("click", () => {
      mainNav.classList.remove("open");
      menuToggle?.setAttribute("aria-expanded", "false");
      menuToggle?.setAttribute("aria-label", "Open navigation");
    });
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
    document.querySelector("#searchToggle")?.setAttribute("aria-expanded", String(Boolean(isOpen)));
    if (isOpen) searchInput?.focus();
  });

  document.querySelector("#closeSearch")?.addEventListener("click", () => {
    searchPanel?.classList.remove("open");
    searchPanel?.setAttribute("aria-hidden", "true");
    document.querySelector("#searchToggle")?.setAttribute("aria-expanded", "false");
  });

  searchInput?.addEventListener("input", event => {
    state.search = event.target.value;
    renderProducts();
  });
  document.querySelector("#searchToggle")?.setAttribute("aria-expanded", "false");
  document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      searchPanel?.classList.remove("open");
      searchPanel?.setAttribute("aria-hidden", "true");
      document.querySelector("#searchToggle")?.setAttribute("aria-expanded", "false");
      closeCartDrawer();
      mainNav?.classList.remove("open");
      menuToggle?.setAttribute("aria-expanded", "false");
      menuToggle?.setAttribute("aria-label", "Open navigation");
    }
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

  document.querySelectorAll("[data-account-tab]").forEach(tab => {
    tab.addEventListener("click", () => showAccountTab(tab.dataset.accountTab));
  });


document.querySelector("#accountButton")?.addEventListener("click", async () => {
  const token = getAuthToken();

  if (!token) {
    showAccountTab("register");
    accountModal?.showModal();
    return;
  }

  try {
    const response = await fetch(`${API_BASE}/api/me`, {
      headers: getAuthHeaders()
    });

    const result = await response.json();

    if (!response.ok) {
      if (response.status === 401) {
        clearSession();
        showAccountTab("login");
      }
      throw new Error(result.message || "Unable to load profile");
    }

    showProfile(result.user);

  } catch (error) {
    showToast(error.message);
    if (!getAuthToken()) {
      accountModal?.showModal();
    }
  }
});

document.querySelector("#closeProfile")?.addEventListener("click", () => {
  document.querySelector("#profileModal")?.close();
});

document.querySelector("#profileLogout")?.addEventListener("click", async () => {
  let logoutFailed = false;
  try {
    const response = await fetch(`${API_BASE}/api/logout`, {
      method: "POST",
      headers: getAuthHeaders()
    });
    logoutFailed = !response.ok;
  } catch {
    logoutFailed = true;
  }

  clearSession();

  document.querySelector("#profileModal")?.close();
  showToast(logoutFailed ? "Signed out on this device; server sign-out could not be confirmed." : "Logged out successfully");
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
    const password = String(formData.get("password") || "");
    const confirmPassword = String(formData.get("confirmPassword") || "");

    if (password !== confirmPassword) {
      if (accountMessage) accountMessage.textContent = "Passwords do not match.";
      return;
    }

    const submitButton = accountForm.querySelector('button[type="submit"]');
    if (submitButton) submitButton.disabled = true;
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

      if (!saveSession(result.user, result.token)) {
        if (accountMessage) accountMessage.textContent = "Your browser could not save your sign-in. Enable site storage and try again.";
        return;
      }

      accountForm.reset();
      hideAccountPasswords();
      accountModal?.close();
      showProfile(result.user);
      showToast("Account saved. Your profile is now open.");
    } catch (error) {
      if (accountMessage) accountMessage.textContent = error.message;
    } finally {
      if (submitButton) submitButton.disabled = false;
    }
  });

  const loginForm = document.querySelector("#loginForm");
  loginForm?.addEventListener("submit", async event => {
    event.preventDefault();
    const loginMessage = document.querySelector("#loginMessage");
    if (loginMessage) loginMessage.textContent = "";

    const submitButton = loginForm.querySelector('button[type="submit"]');
    if (submitButton) submitButton.disabled = true;
    const formData = new FormData(loginForm);
    try {
      const response = await fetch(`${API_BASE}/api/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: formData.get("email"),
          password: formData.get("password")
        })
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.message || "Sign in failed");
      }

      if (!saveSession(result.user, result.token)) {
        if (loginMessage) loginMessage.textContent = "Your browser could not save your sign-in. Enable site storage and try again.";
        return;
      }
      loginForm.reset();
      accountModal?.close();
      showToast("Welcome back to Homora");
    } catch (error) {
      if (loginMessage) loginMessage.textContent = error.message;
    } finally {
      if (submitButton) submitButton.disabled = false;
    }
  });

  const checkoutModal = document.querySelector("#checkoutModal");
  const checkoutForm = document.querySelector("#checkoutForm");

  document.querySelector("#closeCheckout")?.addEventListener("click", () => {
    checkoutModal?.close();
  });

  checkoutForm?.addEventListener("submit", async event => {
    event.preventDefault();
    const token = getAuthToken();

    if (!token) {
      showToast("Please create an account before ordering.");
      checkoutModal?.close();
      showAccountTab("register");
      accountModal?.showModal();
      return;
    }

    const placeOrderButton = checkoutForm.querySelector('button[type="submit"]');
    if (placeOrderButton) placeOrderButton.disabled = true;
    try {
      const checkoutData = new FormData(checkoutForm);
      const checkoutDetails = {
        name: checkoutData.get("name"),
        email: checkoutData.get("email"),
        phone: checkoutData.get("phone"),
        country: checkoutData.get("country"),
        address: checkoutData.get("address"),
        address2: checkoutData.get("address2"),
        city: checkoutData.get("city"),
        state: checkoutData.get("state"),
        postal: checkoutData.get("postal"),
        payment: "Cash on delivery"
      };
      const response = await fetch(`${API_BASE}/api/orders`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          items: state.cart.map(({ id, quantity }) => ({ id, quantity })),
          ...checkoutDetails
        })
      });
      const result = await response.json();
      if (!response.ok) {
        if (response.status === 401) {
          clearSession();
          checkoutModal?.close();
          showAccountTab("login");
          accountModal?.showModal();
        }
        throw new Error(result.message || "Order request failed");
      }

      const orderNumber = document.querySelector("#orderNumber");
      if (orderNumber) {
        orderNumber.textContent = result.order.id;
      }

      state.cart = [];
      saveCart();
      renderCart();
      checkoutForm.reset();
      checkoutModal?.close();
      document.querySelector("#orderModal")?.showModal();
    } catch (error) {
      showToast(error.message || "Unable to place order");
    } finally {
      if (placeOrderButton) placeOrderButton.disabled = false;
    }
  });

  document.querySelector("#finishOrder")?.addEventListener("click", () => {
    document.querySelector("#orderModal")?.close();
  });

  document.querySelector("#newsletterForm")?.addEventListener("submit", async event => {
    event.preventDefault();
    const emailInput = document.querySelector("#newsletterEmail");
    const msg = document.querySelector("#newsletterMessage");
    const submitButton = event.currentTarget.querySelector('button[type="submit"]');
    if (!emailInput || !msg || !submitButton) return;

    msg.textContent = "";
    submitButton.disabled = true;
    try {
      const response = await fetch(`${API_BASE}/api/newsletter`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: emailInput.value })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Subscription failed");
      msg.textContent = result.message;
      emailInput.value = "";
    } catch (error) {
      msg.textContent = error.message || "Unable to subscribe right now. Please try again.";
    } finally {
      submitButton.disabled = false;
    }
  });
}

document.addEventListener("DOMContentLoaded", () => {
  const currentYear = document.querySelector("#currentYear");
  if (currentYear) currentYear.textContent = String(new Date().getFullYear());
  renderProducts();
  renderCart();
  setupEventListeners();
});
