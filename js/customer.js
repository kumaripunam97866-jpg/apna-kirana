// ============================================================
// Customer page (bina login)
// URL: index.html?shop=<shop-code>
// ============================================================

import {
  sb, isConfigured, CATEGORY_HI, CATEGORY_EMOJI, ceilPrice, money, qtyLabel, rateLabel,
  esc, istNowMinutes, hhmmToMinutes, isShopOpenNow, waLink, toast,
} from "./common.js";

const $ = (id) => document.getElementById(id);

const state = {
  shop: null,
  items: [],
  itemMap: new Map(),
  cart: {}, // { shop_item_id: qty }
  lang: "hi",
  category: "All",
  search: "",
  open: false,
  cartKey: "",
};

// ---------- Chhote text dono bhasha me ----------
const T = {
  hi: {
    search: "Item khojo...",
    all: "सब",
    open: "खुली है",
    closed: "बंद है",
    closedBanner: "🔒 दुकान अभी बंद है — अभी ऑर्डर नहीं हो सकता।",
    outStock: "Stock खत्म",
    billBtn: "Bill देखो →",
    items: "item",
    bill: "Bill",
    back: "← वापस",
    name: "आपका नाम",
    namePh: "जैसे: राहुल",
    phone: "WhatsApp नंबर (10 digit)",
    phonePh: "9876543210",
    placeOrder: "Order करो",
    placing: "Order ja raha hai...",
    emptyCart: "Cart खाली है।",
    total: "कुल",
    noItems: "कोई item नहीं मिला।",
    doneTitle: "Order placed!",
    doneMsg: "Collect it from shop after 10 minutes.",
    orderNo: "Order नंबर",
    shopLbl: "दुकान",
    waBill: "WhatsApp पर bill भेजो",
    moreOrder: "और order करो",
    cartIn: "Cart में:",
    errName: "अपना नाम लिखो।",
    errPhone: "10 digit का WhatsApp नंबर डालो।",
    closedErr: "दुकान अब बंद है। Order नहीं हो सकता।",
    stockErr: "कोई item out of stock हो गया। Bill फिर से देखो।",
    rate: "रेट",
  },
  en: {
    search: "Search item...",
    all: "All",
    open: "Open",
    closed: "Closed",
    closedBanner: "🔒 Shop is closed right now — ordering is off.",
    outStock: "Out of stock",
    billBtn: "View bill →",
    items: "item",
    bill: "Bill",
    back: "← Back",
    name: "Your name",
    namePh: "e.g. Rahul",
    phone: "WhatsApp number (10 digits)",
    phonePh: "9876543210",
    placeOrder: "Place order",
    placing: "Placing order...",
    emptyCart: "Cart is empty.",
    total: "Total",
    noItems: "No items found.",
    doneTitle: "Order placed!",
    doneMsg: "Collect it from shop after 10 minutes.",
    orderNo: "Order number",
    shopLbl: "Shop",
    waBill: "Send bill on WhatsApp",
    moreOrder: "Order more",
    cartIn: "In cart:",
    errName: "Please write your name.",
    errPhone: "Enter a 10 digit WhatsApp number.",
    closedErr: "Shop is closed now. Order cannot be placed.",
    stockErr: "Some item went out of stock. Please check the bill again.",
    rate: "Rate",
  },
};
const t = (key) => T[state.lang][key];

// ============================================================
// START
// ============================================================
init();

async function init() {
  if (!isConfigured()) {
    showFatal("Website setup baaki hai", "Supabase ki details abhi nahi daali gayi. Dukaandaar ko batao.");
    return;
  }
  const code = new URLSearchParams(location.search).get("shop");
  if (!code) {
    showFatal("Shop code nahi mila", "Link adhura hai. Dukaan ka QR code ya poora link dobara kholo.");
    return;
  }

  try {
    const { data: shop, error: shopErr } = await sb
      .from("shops")
      .select("id, name, shop_code, status, is_open, auto_time, open_time, close_time")
      .eq("shop_code", code.toLowerCase())
      .maybeSingle();

    if (shopErr) throw shopErr;
    if (!shop) {
      showFatal("Dukaan nahi mili", "Ye shop code kisi dukaan ka nahi hai. QR code dobara scan karo.");
      return;
    }

    const { data: items, error: itemsErr } = await sb
      .from("shop_items")
      .select("id, name_hi, name_en, category, kind, unit, rate, in_stock, image_url")
      .eq("shop_id", shop.id)
      .eq("is_active", true)
      .order("name_en", { ascending: true });
    if (itemsErr) throw itemsErr;

    state.shop = shop;
    state.items = items || [];
    state.itemMap = new Map(state.items.map((i) => [i.id, i]));
    state.cartKey = "ak_cart_" + shop.shop_code;

    // Saved cart wapas laao
    try {
      const saved = JSON.parse(localStorage.getItem(state.cartKey) || "{}");
      for (const [id, q] of Object.entries(saved || {})) {
        if (state.itemMap.has(id) && Number(q) > 0) state.cart[id] = Number(q);
      }
    } catch { /* ignore */ }

    // Saved language
    const savedLang = localStorage.getItem("ak_lang");
    if (savedLang === "en" || savedLang === "hi") state.lang = savedLang;

    $("loading").classList.add("hidden");
    $("main").classList.remove("hidden");
    document.title = shop.name;

    state.open = isShopOpenNow(shop);

    $("shopName").textContent = shop.name;
    $("langBtn").textContent = state.lang === "hi" ? "EN" : "हिं";
    $("langBtn").onclick = () => {
      state.lang = state.lang === "hi" ? "en" : "hi";
      localStorage.setItem("ak_lang", state.lang);
      $("langBtn").textContent = state.lang === "hi" ? "EN" : "हिं";
      $("searchInput").placeholder = t("search");
      renderHeaderBadge();
      renderChips();
      renderItems();
      updateCartBar();
      if (!$("billView").classList.contains("hidden")) {
        const _name = $("custName")?.value ?? "";
        const _phone = $("custPhone")?.value ?? "";
        renderBill();
        if (_name) $("custName").value = _name;
        if (_phone) $("custPhone").value = _phone;
      }
    };

    $("searchInput").placeholder = t("search");
    $("searchInput").addEventListener("input", (e) => {
      state.search = e.target.value.trim().toLowerCase();
      renderItems();
    });

    renderHeaderBadge();
    renderChips();
    renderItems();
    updateCartBar();

    $("billBack").onclick = closeBill;
    $("showBillBtn").onclick = openBill;
  } catch (e) {
    console.error(e);
    showFatal("Kuch galat hua", "Internet check karo ya thodi der baad try karo.");
  }
}

function showFatal(title, msg) {
  $("loading").classList.add("hidden");
  $("main").classList.add("hidden");
  $("fatal").classList.remove("hidden");
  $("fatalTitle").textContent = title;
  $("fatalMsg").textContent = msg;
}

function renderHeaderBadge() {
  const badge = $("openBadge");
  badge.textContent = state.open ? t("open") : t("closed");
  badge.className = "badge " + (state.open ? "badge-green" : "badge-red");
  $("closedBanner").textContent = t("closedBanner");
  $("closedBanner").classList.toggle("hidden", state.open);
}

// ---------- Category chips ----------
function renderChips() {
  const cats = ["All", ...Array.from(new Set(state.items.map((i) => i.category || "Others")))];
  if (!cats.includes(state.category)) state.category = "All";
  const box = $("chips");
  box.innerHTML = cats
    .map((c) => {
      const label =
        c === "All"
          ? t("all")
          : (state.lang === "hi" ? (CATEGORY_HI[c] || c) : c);
      const emoji = c === "All" ? "🛒" : (CATEGORY_EMOJI[c] || "📦");
      return `<button type="button" class="chip ${state.category === c ? "active" : ""}" data-cat="${esc(c)}">${emoji} ${esc(label)}</button>`;
    })
    .join("");
  box.querySelectorAll(".chip").forEach((btn) => {
    btn.onclick = () => {
      state.category = btn.dataset.cat;
      renderChips();
      renderItems();
    };
  });
}

// ---------- Item list ----------
function itemName(item) {
  return state.lang === "hi" ? (item.name_hi || item.name_en) : (item.name_en || item.name_hi);
}

function renderItems() {
  const list = $("itemsList");
  let items = state.items.filter((i) => {
    if (state.category !== "All" && i.category !== state.category) return false;
    if (state.search) {
      const hay = `${i.name_hi} ${i.name_en}`.toLowerCase();
      if (!hay.includes(state.search)) return false;
    }
    return true;
  });

  if (!items.length) {
    list.innerHTML = `<div class="empty"><div class="big">🔍</div>${esc(t("noItems"))}</div>`;
    return;
  }

  // Category ke hisaab se group karo
  let html = "";
  let lastCat = null;
  if (state.category === "All") {
    items = [...items].sort((a, b) => (a.category || "").localeCompare(b.category || ""));
  }
  for (const item of items) {
    if (state.category === "All" && item.category !== lastCat) {
      lastCat = item.category;
      const catLabel = state.lang === "hi" ? (CATEGORY_HI[lastCat] || lastCat || "Others") : (lastCat || "Others");
      html += `<div class="c-cat-title">${CATEGORY_EMOJI[lastCat] || "📦"} ${esc(catLabel)}</div>`;
    }
    html += renderItemCard(item);
  }
  list.innerHTML = html;

  // Button events (ek hi listener se)
  list.onclick = onItemClick;
}

function renderItemCard(item) {
  const name = itemName(item);
  const qty = state.cart[item.id] || 0;
  const img = item.image_url
    ? `<img src="${esc(item.image_url)}" alt="${esc(name)}" loading="lazy">`
    : (CATEGORY_EMOJI[item.category] || "🛍️");

  let actions = "";
  if (!item.in_stock) {
    actions = `<span class="oos-label">${esc(t("outStock"))}</span>`;
  } else if (item.kind === "loose") {
    const parts =
      item.unit === "litre"
        ? [{ q: 0.25, l: "250ml" }, { q: 0.5, l: "500ml" }, { q: 1, l: "1L" }]
        : [{ q: 0.25, l: "250g" }, { q: 0.5, l: "500g" }, { q: 1, l: "1kg" }];
    actions = parts
      .map(
        (p) =>
          `<button type="button" class="qty-btn" data-add="${item.id}" data-qty="${p.q}">${p.l}<small>${money(ceilPrice(item.rate, p.q))}</small></button>`
      )
      .join("");
    if (qty > 0) {
      actions += `<div><span class="in-cart">${esc(t("cartIn"))} ${esc(qtyLabel(qty, item.unit))} <button type="button" data-clear="${item.id}" aria-label="hatao">✕</button></span></div>`;
    }
  } else {
    actions = `<div class="stepper">
        <button type="button" data-dec="${item.id}" aria-label="kam">−</button>
        <span>${qty}</span>
        <button type="button" data-inc="${item.id}" aria-label="zyada">+</button>
      </div>`;
  }

  return `<article class="c-item ${item.in_stock ? "" : "oos"}">
    <div class="c-item-img">${img}</div>
    <div class="c-item-info">
      <div class="c-item-name">${esc(name)}</div>
      <div class="c-item-rate">${esc(rateLabel(item.rate, item.unit))}</div>
      <div class="c-item-actions">${actions}</div>
    </div>
  </article>`;
}

function onItemClick(e) {
  const addBtn = e.target.closest("[data-add]");
  const incBtn = e.target.closest("[data-inc]");
  const decBtn = e.target.closest("[data-dec]");
  const clearBtn = e.target.closest("[data-clear]");

  if (addBtn) {
    const id = addBtn.dataset.add;
    const q = Number(addBtn.dataset.qty);
    const item = state.itemMap.get(id);
    if (!item || !item.in_stock) return;
    const cur = state.cart[id] || 0;
    const next = Math.round((cur + q) * 100) / 100;
    if (next > 20) return toast(state.lang === "hi" ? "Bahut zyada ho gaya (max 20 kg/L)." : "Too much (max 20 kg/L).");
    state.cart[id] = next;
    afterCartChange();
  } else if (incBtn) {
    const id = incBtn.dataset.inc;
    const item = state.itemMap.get(id);
    if (!item || !item.in_stock) return;
    const next = (state.cart[id] || 0) + 1;
    if (next > 100) return toast(state.lang === "hi" ? "Max 100 piece." : "Max 100 pcs.");
    state.cart[id] = next;
    afterCartChange();
  } else if (decBtn) {
    const id = decBtn.dataset.dec;
    const next = (state.cart[id] || 0) - 1;
    if (next <= 0) delete state.cart[id];
    else state.cart[id] = next;
    afterCartChange();
  } else if (clearBtn) {
    delete state.cart[clearBtn.dataset.clear];
    afterCartChange();
  }
}

function afterCartChange() {
  try { localStorage.setItem(state.cartKey, JSON.stringify(state.cart)); } catch { /* ignore */ }
  renderItems();
  updateCartBar();
}

// ---------- Cart calculations ----------
function cartLines() {
  const lines = [];
  let total = 0;
  let count = 0;
  for (const [id, qty] of Object.entries(state.cart)) {
    const item = state.itemMap.get(id);
    if (!item || qty <= 0) continue;
    const price = ceilPrice(item.rate, qty);
    total += price;
    count += 1;
    lines.push({ item, qty, price });
  }
  return { lines, total, count };
}

function updateCartBar() {
  const { total, count } = cartLines();
  const bar = $("cartBar");
  if (count === 0) {
    bar.classList.add("hidden");
  } else {
    bar.classList.remove("hidden");
    $("cartCount").textContent = `${count} ${t("items")}`;
    $("cartTotal").textContent = money(total);
    $("showBillBtn").textContent = t("billBtn");
  }
}

// ============================================================
// BILL PAGE
// ============================================================
function openBill() {
  renderBill();
  $("billView").classList.remove("hidden");
  window.scrollTo(0, 0);
}

function closeBill() {
  $("billView").classList.add("hidden");
}

function renderBill() {
  const body = $("billBody");
  const { lines, total, count } = cartLines();
  $("billBack").textContent = t("back");

  if (count === 0) {
    body.innerHTML = `<div class="empty"><div class="big">🛒</div>${esc(t("emptyCart"))}</div>`;
    return;
  }

  const linesHtml = lines
    .map(
      (l) => `<div class="bill-line">
        <div>
          <div class="bl-name">${esc(itemName(l.item))}</div>
          <div class="bl-sub">${esc(qtyLabel(l.qty, l.item.unit))} × ${esc(rateLabel(l.item.rate, l.item.unit))}</div>
        </div>
        <div class="bl-price">${money(l.price)}</div>
      </div>`
    )
    .join("");

  const orderDisabled = state.open ? "" : "disabled";
  const closedNote = state.open ? "" : `<div class="note-box">${esc(t("closedBanner"))}</div>`;

  body.innerHTML = `
    <div class="card">
      <div class="bill-lines">${linesHtml}</div>
      <div class="bill-total"><span>${esc(t("total"))}</span><span>${money(total)}</span></div>
      <div class="muted">${count} ${esc(t("items"))}</div>
    </div>
    ${closedNote}
    <div class="card mt12">
      <div class="field">
        <label class="label" for="custName">${esc(t("name"))} *</label>
        <input class="input" id="custName" type="text" maxlength="40" placeholder="${esc(t("namePh"))}" autocomplete="name">
      </div>
      <div class="field">
        <label class="label" for="custPhone">${esc(t("phone"))} *</label>
        <input class="input" id="custPhone" type="tel" inputmode="numeric" maxlength="10" placeholder="${esc(t("phonePh"))}" autocomplete="tel">
      </div>
      <div id="orderErr" class="err-box hidden"></div>
      <button class="btn btn-primary btn-lg btn-block" id="placeOrderBtn" type="button" ${orderDisabled}>
        ${esc(t("placeOrder"))} · ${money(total)}
      </button>
      <p class="muted mt8 center">Pickup only · Pay at shop</p>
    </div>
  `;

  // Phone me sirf digits
  const phoneInput = $("custPhone");
  phoneInput.addEventListener("input", () => {
    phoneInput.value = phoneInput.value.replace(/\D/g, "").slice(0, 10);
  });

  $("placeOrderBtn").onclick = placeOrder;
}

async function placeOrder() {
  const btn = $("placeOrderBtn");
  const errBox = $("orderErr");
  errBox.classList.add("hidden");

  const name = $("custName").value.trim();
  const phone = $("custPhone").value.replace(/\D/g, "");

  if (name.length < 2) return showOrderErr(t("errName"));
  if (phone.length !== 10) return showOrderErr(t("errPhone"));

  const { lines, total } = cartLines();
  if (!lines.length) return showOrderErr(t("emptyCart"));

  // Sirf item_id + qty jaata hai. Price database khud lagata hai.
  const payload = lines.map((l) => ({ item_id: l.item.id, qty: l.qty }));

  btn.disabled = true;
  btn.textContent = t("placing");

  try {
    const { data, error } = await sb.rpc("place_order", {
      p_shop_code: state.shop.shop_code,
      p_customer_name: name,
      p_customer_phone: phone,
      p_items: payload,
    });

    if (error) {
      const msg = String(error.message || "");
      if (msg.includes("SHOP_CLOSED")) return showOrderErr(t("closedErr"));
      if (msg.includes("OUT_OF_STOCK")) return showOrderErr(t("stockErr"));
      if (msg.includes("ITEM_NOT_FOUND")) return showOrderErr(t("stockErr"));
      if (msg.includes("PHONE_REQUIRED")) return showOrderErr(t("errPhone"));
      if (msg.includes("NAME_REQUIRED")) return showOrderErr(t("errName"));
      console.error(error);
      return showOrderErr("Order nahi ho paya. Dobara try karo.");
    }

    // Done screen dikhao
    showDone(data, name, phone, total);
  } catch (e) {
    console.error(e);
    showOrderErr("Internet check karo. Order nahi gaya.");
  } finally {
    btn.disabled = false;
    if ($("placeOrderBtn")) $("placeOrderBtn").textContent = `${t("placeOrder")} · ${money(total)}`;
  }
}

function showOrderErr(msg) {
  const errBox = $("orderErr");
  errBox.textContent = msg;
  errBox.classList.remove("hidden");
}

// ============================================================
// DONE SCREEN
// ============================================================
function showDone(order, name, phone, clientTotal) {
  // Cart khali
  state.cart = {};
  try { localStorage.removeItem(state.cartKey); } catch { /* ignore */ }

  const total = Number(order.total ?? clientTotal);
  const orderNo = String(order.order_no ?? "").padStart(3, "0");

  const items = Array.isArray(order.items) ? order.items : [];
  const linesHtml = items
    .map(
      (l) => `<div class="bill-line">
        <div>
          <div class="bl-name">${esc(state.lang === "hi" ? (l.name_hi || l.name_en) : (l.name_en || l.name_hi))}</div>
          <div class="bl-sub">${esc(qtyLabel(l.qty, l.unit))}</div>
        </div>
        <div class="bl-price">${money(l.price)}</div>
      </div>`
    )
    .join("");

  // WhatsApp bill text
  const waText = [
    `*${state.shop.name}*`,
    `Order No: #${orderNo}`,
    `Name: ${name}`,
    "",
    ...items.map((l) => {
      const nm = state.lang === "hi" ? (l.name_hi || l.name_en) : (l.name_en || l.name_hi);
      return `• ${nm} — ${qtyLabel(l.qty, l.unit)} — ₹${l.price}`;
    }),
    "",
    `Total: ₹${total}`,
    "Pickup from shop after 10 minutes.",
  ].join("\n");

  const waShareUrl = `https://wa.me/?text=${encodeURIComponent(waText)}`;

  $("doneView").innerHTML = `
    <div class="done-inner">
      <div class="done-icon">✓</div>
      <div class="done-title">${esc(t("doneTitle"))}</div>
      <div class="done-msg">${esc(t("doneMsg"))}</div>
      <div class="order-no-box">
        <small>${esc(t("orderNo"))}</small>
        <strong>#${esc(orderNo)}</strong>
        <small>${esc(t("shopLbl"))}: ${esc(state.shop.name)}</small>
      </div>
      <div class="card">
        <div class="bill-lines">${linesHtml}</div>
        <div class="bill-total"><span>${esc(t("total"))}</span><span>${money(total)}</span></div>
      </div>
      <a class="btn btn-primary btn-lg btn-block mt16" href="${waShareUrl}" target="_blank" rel="noopener">📲 ${esc(t("waBill"))}</a>
      <button class="btn btn-outline btn-block mt12" id="moreOrderBtn" type="button">${esc(t("moreOrder"))}</button>
    </div>
  `;
  $("doneView").classList.remove("hidden");
  $("billView").classList.add("hidden");
  window.scrollTo(0, 0);

  $("moreOrderBtn").onclick = () => {
    $("doneView").classList.add("hidden");
    $("doneView").innerHTML = "";
    // Dukaan ki latest open/closed status dobara lo
    refreshShopStatus();
    renderItems();
    updateCartBar();
  };
}

async function refreshShopStatus() {
  try {
    const { data } = await sb
      .from("shops")
      .select("id, name, shop_code, status, is_open, auto_time, open_time, close_time")
      .eq("id", state.shop.id)
      .maybeSingle();
    if (data) {
      state.shop = data;
      state.open = isShopOpenNow(data);
      renderHeaderBadge();
    }
  } catch { /* ignore */ }
}

// PWA install button
let deferredInstallPromptCust = null;
const installAppBtnCust = document.getElementById("installAppBtn");
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredInstallPromptCust = e;
  if (installAppBtnCust) installAppBtnCust.classList.remove("hidden");
});
if (installAppBtnCust) {
  installAppBtnCust.addEventListener("click", async () => {
    if (!deferredInstallPromptCust) return;
    deferredInstallPromptCust.prompt();
    const { outcome } = await deferredInstallPromptCust.userChoice;
    deferredInstallPromptCust = null;
    installAppBtnCust.classList.add("hidden");
    if (outcome === "accepted") toast("App install ho gaya ✓");
  });
}
window.addEventListener("appinstalled", () => {
  deferredInstallPromptCust = null;
  if (installAppBtnCust) installAppBtnCust.classList.add("hidden");
});
