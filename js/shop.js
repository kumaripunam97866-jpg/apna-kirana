// ============================================================
// Shopkeeper page (login zaroori)
// ============================================================

import {
  sb, isConfigured, CATEGORY_HI, CATEGORY_EMOJI, CATEGORIES, ceilPrice, money, qtyLabel,
  rateLabel, esc, isShopOpenNow, formatIST, istTodayStr, waLink, toast, drawQR, customerLink,
  authErrorMsg,
} from "./common.js";

const $ = (id) => document.getElementById(id);

const state = {
  user: null,
  profile: null,
  shop: null,
  tab: "orders",
  orders: [],
  orderSub: "new",
  orderFilterLoaded: false,
  catalog: [],
  shopItems: [],
  itemsSub: "common",
  salesDate: null,
  channel: null,
  seenOrders: new Set(),
};

// ============================================================
// INIT
// ============================================================
init();

async function init() {
  if (!isConfigured()) {
    $("loading").classList.add("hidden");
    $("loginScreen").classList.remove("hidden");
    $("loginErr").textContent = "Website setup baaki hai. Supabase details js/config.js me daalo.";
    $("loginErr").classList.remove("hidden");
    $("loginBtn").disabled = true;
    return;
  }

  $("loginBtn").onclick = doLogin;
  $("loginPass").addEventListener("keydown", (e) => { if (e.key === "Enter") doLogin(); });
  $("loginEmail").addEventListener("keydown", (e) => { if (e.key === "Enter") $("loginPass").focus(); });
  $("changeBtn").onclick = doChangePassword;
  $("logoutBtn").onclick = doLogout;

  document.querySelectorAll(".bottom-nav button").forEach((b) => {
    b.onclick = () => showTab(b.dataset.tab);
  });

  try {
    const { data: { session } } = await sb.auth.getSession();
    if (session?.user) {
      await routeUser(session.user);
    } else {
      showLogin();
    }
  } catch (e) {
    console.error(e);
    showLogin();
  }
}

function showLogin() {
  $("loading").classList.add("hidden");
  $("changeScreen").classList.add("hidden");
  $("app").classList.add("hidden");
  $("loginScreen").classList.remove("hidden");
}

async function doLogin() {
  $("loginErr").classList.add("hidden");
  const email = $("loginEmail").value.trim();
  const password = $("loginPass").value;
  if (!email || !password) {
    $("loginErr").textContent = "Email aur password dono daalo.";
    $("loginErr").classList.remove("hidden");
    return;
  }

  try {
    if ("Notification" in window && Notification.permission === "default") {
      Notification.requestPermission();
    }
  } catch { /* ignore */ }

  const btn = $("loginBtn");
  btn.disabled = true;
  btn.textContent = "Login ho raha hai...";
  try {
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) {
      $("loginErr").textContent = authErrorMsg(error);
      $("loginErr").classList.remove("hidden");
      return;
    }
    $("loginPass").value = "";
    await routeUser(data.user);
  } catch (e) {
    console.error(e);
    $("loginErr").textContent = "Internet check karo.";
    $("loginErr").classList.remove("hidden");
  } finally {
    btn.disabled = false;
    btn.textContent = "Login karo";
  }
}

async function routeUser(user) {
  state.user = user;
  $("loading").classList.remove("hidden");
  $("loginScreen").classList.add("hidden");
  $("changeScreen").classList.add("hidden");
  $("app").classList.add("hidden");

  const { data: profile, error } = await sb
    .from("profiles")
    .select("role, shop_id, must_change_password")
    .eq("id", user.id)
    .maybeSingle();

  if (error || !profile || profile.role !== "shopkeeper" || !profile.shop_id) {
    await sb.auth.signOut();
    showLogin();
    $("loginErr").textContent = "Ye shopkeeper ka login nahi hai. Admin se login lo.";
    $("loginErr").classList.remove("hidden");
    return;
  }

  state.profile = profile;

  if (profile.must_change_password) {
    $("loading").classList.add("hidden");
    $("changeScreen").classList.remove("hidden");
    return;
  }

  await startApp();
}

async function doChangePassword() {
  $("changeErr").classList.add("hidden");
  const p1 = $("newPass").value;
  const p2 = $("newPass2").value;
  if (p1.length < 6) return showChangeErr("Password kam se kam 6 letter ka ho.");
  if (p1 !== p2) return showChangeErr("Dono password same nahi hain.");
  if (p1 === "password" || p1 === "123456") return showChangeErr("Itna aasan password mat rakho.");

  const btn = $("changeBtn");
  btn.disabled = true;
  btn.textContent = "Save ho raha hai...";
  try {
    const { error } = await sb.auth.updateUser({ password: p1 });
    if (error) return showChangeErr(authErrorMsg(error));
    await sb.from("profiles").update({ must_change_password: false }).eq("id", state.user.id);
    state.profile.must_change_password = false;
    $("newPass").value = "";
    $("newPass2").value = "";
    await startApp();
    toast("Password set ho gaya ✓");
  } catch (e) {
    console.error(e);
    showChangeErr("Internet check karo.");
  } finally {
    btn.disabled = false;
    btn.textContent = "Password save karo";
  }
}

function showChangeErr(msg) {
  $("changeErr").textContent = msg;
  $("changeErr").classList.remove("hidden");
}

async function doLogout() {
  try {
    if (state.channel) sb.removeChannel(state.channel);
    await sb.auth.signOut();
  } catch { /* ignore */ }
  location.reload();
}

// ============================================================
// MAIN APP
// ============================================================
async function startApp() {
  $("loading").classList.remove("hidden");
  try {
    const { data: shop, error } = await sb
      .from("shops")
      .select("id, name, shop_code, status, is_open, auto_time, open_time, close_time, owner_email")
      .eq("id", state.profile.shop_id)
      .maybeSingle();
    if (error || !shop) throw error || new Error("Shop not found");

    state.shop = shop;
    state.salesDate = istTodayStr();

    $("loading").classList.add("hidden");
    $("loginScreen").classList.add("hidden");
    $("changeScreen").classList.add("hidden");
    $("app").classList.remove("hidden");

    renderTop();
    showTab("orders");
    setupRealtime();
  } catch (e) {
    console.error(e);
    $("loading").classList.add("hidden");
    showLogin();
    $("loginErr").textContent = "Dukaan load nahi hui. Admin se baat karo.";
    $("loginErr").classList.remove("hidden");
  }
}

function renderTop() {
  $("shopTitle").textContent = state.shop.name;
  const open = isShopOpenNow(state.shop);
  const badge = $("shopStatusBadge");
  badge.textContent = open ? "Khuli hai" : "Band hai";
  badge.className = "badge " + (open ? "badge-green" : "badge-red");
}

function showTab(name) {
  state.tab = name;
  document.querySelectorAll(".bottom-nav button").forEach((b) => {
    b.classList.toggle("active", b.dataset.tab === name);
  });
  ["orders", "items", "sales", "shop", "qr"].forEach((t) => {
    $("tab-" + t).classList.toggle("hidden", t !== name);
  });
  if (name === "orders") loadOrders();
  if (name === "items") loadItemsData();
  if (name === "sales") loadSales();
  if (name === "shop") renderShopTab();
  if (name === "qr") renderQrTab();
}

// ============================================================
// REALTIME + NOTIFICATION (ek hi baar)
// ============================================================
function setupRealtime() {
  if (state.channel) sb.removeChannel(state.channel);
  state.channel = sb
    .channel("orders-" + state.shop.id)
    .on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "orders", filter: `shop_id=eq.${state.shop.id}` },
      (payload) => {
        if (payload.new) notifyNewOrder(payload.new);
        loadOrders();
      }
    )
    .on(
      "postgres_changes",
      { event: "UPDATE", schema: "public", table: "orders", filter: `shop_id=eq.${state.shop.id}` },
      () => loadOrders()
    )
    .subscribe();
}

let audioCtx = null;
function playBeepOnce() {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") audioCtx.resume();
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = "sine";
    o.frequency.value = 880;
    g.gain.setValueAtTime(0.0001, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.25, audioCtx.currentTime + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.6);
    o.connect(g);
    g.connect(audioCtx.destination);
    o.start();
    o.stop(audioCtx.currentTime + 0.65);
  } catch { /* sound na baje to bhi theek */ }
}

function notifyNewOrder(order) {
  if (state.seenOrders.has(order.id)) return;
  state.seenOrders.add(order.id);

  playBeepOnce();
  toast(`Naya order #${order.order_no} — ₹${order.total}`);

  if ("Notification" in window && Notification.permission === "granted") {
    try {
      new Notification(`Naya order #${order.order_no}`, {
        body: `${order.customer_name} — ₹${order.total}`,
        tag: "order-" + order.id,
      });
    } catch { /* ignore */ }
  }
}

// ============================================================
// ORDERS TAB
// ============================================================
async function loadOrders() {
  try {
    const { data, error } = await sb
      .from("orders")
      .select("id, order_no, customer_name, customer_phone, total, status, created_at, order_items(name_hi, name_en, unit, quantity, rate, price)")
      .eq("shop_id", state.shop.id)
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw error;
    state.orders = data || [];

    const newCount = state.orders.filter((o) => o.status === "new").length;
    const dot = $("newOrdersDot");
    dot.textContent = newCount > 9 ? "9+" : String(newCount);
    dot.classList.toggle("hidden", newCount === 0);

    renderOrders();
  } catch (e) {
    console.error(e);
    $("tab-orders").innerHTML = `<div class="err-box">Orders load nahi hue. Internet check karo.</div>`;
  }
}

function renderOrders() {
  const pane = $("tab-orders");
  const counts = {
    new: state.orders.filter((o) => o.status === "new").length,
    accepted: state.orders.filter((o) => o.status === "accepted").length,
    cancelled: state.orders.filter((o) => o.status === "cancelled").length,
  };
  const list = state.orders.filter((o) => o.status === state.orderSub);

  let html = `
    <div class="tabs mb12">
      <button type="button" class="tab ${state.orderSub === "new" ? "active" : ""}" data-osub="new">Naye ${counts.new ? `<span class="cnt">${counts.new}</span>` : ""}</button>
      <button type="button" class="tab ${state.orderSub === "accepted" ? "active" : ""}" data-osub="accepted">Accept ${counts.accepted ? `<span class="cnt">${counts.accepted}</span>` : ""}</button>
      <button type="button" class="tab ${state.orderSub === "cancelled" ? "active" : ""}" data-osub="cancelled">Cancel</button>
    </div>
  `;

  if (!list.length) {
    const msg =
      state.orderSub === "new" ? "Abhi koi naya order nahi hai." :
      state.orderSub === "accepted" ? "Abhi tak koi order accept nahi kiya." :
      "Koi cancel order nahi hai.";
    html += `<div class="empty"><div class="big">📥</div>${msg}</div>`;
  } else {
    html += list.map(renderOrderCard).join("");
  }

  pane.innerHTML = html;

  pane.querySelectorAll("[data-osub]").forEach((b) => {
    b.onclick = () => { state.orderSub = b.dataset.osub; renderOrders(); };
  });
  pane.querySelectorAll("[data-accept]").forEach((b) => {
    b.onclick = () => updateOrderStatus(b.dataset.accept, "accepted");
  });
  pane.querySelectorAll("[data-cancel]").forEach((b) => {
    b.onclick = () => {
      if (confirm("Pakka order cancel karna hai?")) updateOrderStatus(b.dataset.cancel, "cancelled");
    };
  });
}

function renderOrderCard(o) {
  const items = o.order_items || [];
  const itemsHtml = items
    .map(
      (it) => `<div class="order-item-line">
        <span>${esc(it.name_en || it.name_hi)} <span class="muted">(${esc(qtyLabel(it.quantity, it.unit))})</span></span>
        <span>${money(it.price)}</span>
      </div>`
    )
    .join("");

  const waText = `Namaste ${o.customer_name}, aapka order #${o.order_no} (${state.shop.name}) taiyar hai. Kripya dukaan se collect kar lein.`;
  const waBtn = `<a class="btn btn-sm btn-outline" href="${esc(waLink(o.customer_phone, waText))}" target="_blank" rel="noopener">💬 WhatsApp</a>`;

  let actions = "";
  if (o.status === "new") {
    actions = `
      <button type="button" class="btn btn-primary btn-sm grow" data-accept="${o.id}">✓ Accept</button>
      <button type="button" class="btn btn-danger-outline btn-sm" data-cancel="${o.id}">✕ Cancel</button>
      ${waBtn}
    `;
  } else if (o.status === "accepted") {
    actions = `${waBtn}`;
  }

  return `<div class="card order-card ${o.status === "new" ? "new-order" : ""} ${o.status === "cancelled" ? "cancelled" : ""}">
    <div class="order-head">
      <div>
        <div class="order-no">#${String(o.order_no).padStart(3, "0")}</div>
        <div class="order-meta">${esc(o.customer_name)} · ${esc(o.customer_phone)}</div>
        <div class="order-meta">${esc(formatIST(o.created_at, true))}</div>
      </div>
      <span class="badge ${o.status === "new" ? "badge-amber" : o.status === "accepted" ? "badge-green" : "badge-red"}">
        ${o.status === "new" ? "Naya" : o.status === "accepted" ? "Accept" : "Cancel"}
      </span>
    </div>
    <div class="order-items">${itemsHtml || '<span class="muted">Items nahi mile</span>'}</div>
    <div class="order-total-row"><span>Total</span><span>${money(o.total)}</span></div>
    <div class="order-actions">${actions}</div>
  </div>`;
}

async function updateOrderStatus(id, status) {
  try {
    const { error } = await sb.from("orders").update({ status }).eq("id", id).eq("shop_id", state.shop.id);
    if (error) throw error;
    toast(status === "accepted" ? "Order accept ho gaya ✓" : "Order cancel ho gaya");
    await loadOrders();
    if (status === "accepted") state.salesDate = state.salesDate || istTodayStr();
  } catch (e) {
    console.error(e);
    toast("Nahi ho paya. Dobara try karo.");
  }
}

// ============================================================
// ITEMS TAB
// ============================================================
async function loadItemsData() {
  const pane = $("tab-items");
  pane.innerHTML = `<div class="center" style="padding:30px"><div class="spinner" style="margin:0 auto"></div></div>`;
  try {
    const [catRes, siRes] = await Promise.all([
      sb.from("catalog_items").select("id, category, name_hi, name_en, kind, unit, default_rate").order("category").order("name_en"),
      sb.from("shop_items").select("*").eq("shop_id", state.shop.id).order("category").order("name_en"),
    ]);
    if (catRes.error) throw catRes.error;
    if (siRes.error) throw siRes.error;
    state.catalog = catRes.data || [];
    state.shopItems = siRes.data || [];
    renderItemsTab();
  } catch (e) {
    console.error(e);
    pane.innerHTML = `<div class="err-box">Items load nahi hue. Internet check karo.</div>`;
  }
}

function catLabel(c) {
  return `${CATEGORY_EMOJI[c] || "📦"} ${CATEGORY_HI[c] || c || "अन्य"}`;
}

function renderItemsTab() {
  const pane = $("tab-items");
  let html = `
    <div class="tabs mb12">
      <button type="button" class="tab ${state.itemsSub === "common" ? "active" : ""}" data-isub="common">Common list</button>
      <button type="button" class="tab ${state.itemsSub === "my" ? "active" : ""}" data-isub="my">Meri dukaan (${state.shopItems.length})</button>
    </div>
  `;

  if (state.itemsSub === "common") {
    html += `<p class="muted mb8">Jo bechna hai wo tick karo aur rate daalo.</p>`;
    let lastCat = null;
    for (const c of state.catalog) {
      if (c.category !== lastCat) {
        lastCat = c.category;
        html += `<div class="c-cat-title mb8 mt12">${esc(catLabel(c.category))}</div>`;
      }
      const existing = state.shopItems.find((s) => s.catalog_item_id === c.id);
      const rate = existing ? existing.rate : c.default_rate;
      html += `
        <div class="item-row">
          <label class="switch" title="Add / hatao">
            <input type="checkbox" data-cat-check="${c.id}" ${existing ? "checked" : ""}>
            <span class="slider"></span>
          </label>
          <div class="info">
            <div class="nm">${esc(c.name_en)} <span class="muted">· ${esc(c.name_hi)}</span></div>
            <div class="sub">${c.kind === "loose" ? (c.unit === "litre" ? "Loose (L)" : "Loose (kg)") : "Packet"} · ${esc(money(rate))}${c.kind === "loose" ? "/" + (c.unit === "litre" ? "L" : "kg") : "/pc"}</div>
          </div>
          <input class="input" style="width:84px;min-height:38px;padding:6px 8px;text-align:right" type="number" min="0" step="1" value="${Number(rate)}" data-cat-rate="${c.id}" title="Rate">
        </div>`;
    }
  } else {
    html += `<button type="button" class="btn btn-primary btn-block mb12" id="addOwnItemBtn">➕ Apna naya item add karo</button>`;
    if (!state.shopItems.length) {
      html += `<div class="empty"><div class="big">📦</div>Abhi koi item nahi. Common list se tick karo ya apna item add karo.</div>`;
    } else {
      let lastCat = null;
      for (const it of state.shopItems) {
        if (it.category !== lastCat) {
          lastCat = it.category;
          html += `<div class="c-cat-title mb8 mt12">${esc(catLabel(it.category))}</div>`;
        }
        const thumb = it.image_url ? `<img src="${esc(it.image_url)}" alt="">` : (CATEGORY_EMOJI[it.category] || "🛍️");
        html += `
          <div class="item-row">
            <div class="thumb">${thumb}</div>
            <div class="info">
              <div class="nm">${esc(it.name_hi)} <span class="muted">/ ${esc(it.name_en)}</span></div>
              <div class="sub">${esc(rateLabel(it.rate, it.unit))} · ${it.kind === "loose" ? "Loose" : "Packet"} · ${it.in_stock ? "Stock me hai" : "Out of stock"}</div>
              <div class="row mt8">
                <label class="switch" title="Stock ON/OFF">
                  <input type="checkbox" data-stock="${it.id}" ${it.in_stock ? "checked" : ""}>
                  <span class="slider"></span>
                </label>
                <button type="button" class="btn btn-sm" data-edit-item="${it.id}">✏️ Edit</button>
                <button type="button" class="btn btn-sm btn-danger-outline" data-del-item="${it.id}">🗑️</button>
              </div>
            </div>
          </div>`;
      }
    }
  }

  pane.innerHTML = html;

  pane.querySelectorAll("[data-isub]").forEach((b) => {
    b.onclick = () => { state.itemsSub = b.dataset.isub; renderItemsTab(); };
  });

  pane.querySelectorAll("[data-cat-check]").forEach((cb) => {
    cb.onchange = () => toggleCatalogItem(cb.dataset.catCheck, cb.checked);
  });
  pane.querySelectorAll("[data-cat-rate]").forEach((inp) => {
    inp.onchange = () => updateCatalogRate(inp.dataset.catRate, Number(inp.value));
  });

  const addBtn = $("addOwnItemBtn");
  if (addBtn) addBtn.onclick = () => openItemModal(null);
  pane.querySelectorAll("[data-stock]").forEach((cb) => {
    cb.onchange = () => toggleStock(cb.dataset.stock, cb.checked);
  });
  pane.querySelectorAll("[data-edit-item]").forEach((b) => {
    b.onclick = () => {
      const it = state.shopItems.find((x) => x.id === b.dataset.editItem);
      if (it) openItemModal(it);
    };
  });
  pane.querySelectorAll("[data-del-item]").forEach((b) => {
    b.onclick = () => deleteShopItem(b.dataset.delItem);
  });
}

async function toggleCatalogItem(catalogId, add) {
  const c = state.catalog.find((x) => x.id === catalogId);
  if (!c) return;
  try {
    if (add) {
      const rateInput = document.querySelector(`[data-cat-rate="${catalogId}"]`);
      const rate = Math.max(0, Number(rateInput?.value ?? c.default_rate) || 0);
      const { data, error } = await sb.from("shop_items").insert({
        shop_id: state.shop.id,
        catalog_item_id: c.id,
        name_hi: c.name_hi,
        name_en: c.name_en,
        category: c.category,
        kind: c.kind,
        unit: c.unit,
        rate,
        in_stock: true,
        is_active: true,
      }).select("*").single();
      if (error) throw error;
      state.shopItems.push(data);
      toast("Item add ho gaya ✓");
    } else {
      const existing = state.shopItems.find((s) => s.catalog_item_id === catalogId);
      if (existing) {
        const { error } = await sb.from("shop_items").delete().eq("id", existing.id);
        if (error) throw error;
        state.shopItems = state.shopItems.filter((s) => s.id !== existing.id);
        toast("Item hata diya");
      }
    }
  } catch (e) {
    console.error(e);
    toast("Nahi ho paya. Dobara try karo.");
    await loadItemsData();
  }
}

async function updateCatalogRate(catalogId, rate) {
  const existing = state.shopItems.find((s) => s.catalog_item_id === catalogId);
  if (!existing || !isFinite(rate) || rate < 0) return;
  try {
    const { error } = await sb.from("shop_items").update({ rate }).eq("id", existing.id);
    if (error) throw error;
    existing.rate = rate;
    toast("Rate save ho gaya ✓");
  } catch (e) {
    console.error(e);
    toast("Rate save nahi hua.");
  }
}

async function toggleStock(itemId, inStock) {
  try {
    const { error } = await sb.from("shop_items").update({ in_stock: inStock }).eq("id", itemId);
    if (error) throw error;
    const it = state.shopItems.find((x) => x.id === itemId);
    if (it) it.in_stock = inStock;
    toast(inStock ? "Stock ON ✓" : "Out of stock ✓");
  } catch (e) {
    console.error(e);
    toast("Nahi ho paya.");
    await loadItemsData();
  }
}

async function deleteShopItem(itemId) {
  if (!confirm("Item dukaan se hata dena hai?")) return;
  try {
    const { error } = await sb.from("shop_items").delete().eq("id", itemId);
    if (error) throw error;
    state.shopItems = state.shopItems.filter((s) => s.id !== itemId);
    toast("Item hat gaya");
    renderItemsTab();
  } catch (e) {
    console.error(e);
    toast("Nahi ho paya.");
  }
}

// ---------- Add / Edit item modal ----------
function openItemModal(item) {
  const isEdit = !!item;
  const it = item || {
    name_hi: "", name_en: "", category: "Others", kind: "packet", unit: "piece",
    rate: 0, image_url: null,
  };

  $("modalRoot").innerHTML = `
    <div class="modal-backdrop" id="itemModal">
      <div class="modal">
        <div class="modal-head">
          <h3 style="margin:0">${isEdit ? "Item edit karo" : "Naya item add karo"}</h3>
          <button type="button" class="btn btn-ghost btn-sm" id="closeModal">✕</button>
        </div>
        <div class="field"><label class="label">Naam (Hindi) *</label><input class="input" id="imHi" value="${esc(it.name_hi)}" placeholder="जैसे: दाल"></div>
        <div class="field"><label class="label">Name (English) *</label><input class="input" id="imEn" value="${esc(it.name_en)}" placeholder="e.g. Dal"></div>
        <div class="row">
          <div class="field grow"><label class="label">Category</label>
            <select class="input" id="imCat">${CATEGORIES.map((c) => `<option value="${c}" ${it.category === c ? "selected" : ""}>${CATEGORY_HI[c]} / ${c}</option>`).join("")}</select>
          </div>
          <div class="field grow"><label class="label">Type</label>
            <select class="input" id="imKind">
              <option value="loose" ${it.kind === "loose" ? "selected" : ""}>Loose (khula)</option>
              <option value="packet" ${it.kind === "packet" ? "selected" : ""}>Packet</option>
            </select>
          </div>
        </div>
        <div class="row">
          <div class="field grow"><label class="label">Unit</label>
            <select class="input" id="imUnit">
              <option value="kg" ${it.unit === "kg" ? "selected" : ""}>kg</option>
              <option value="litre" ${it.unit === "litre" ? "selected" : ""}>litre</option>
              <option value="piece" ${it.unit === "piece" ? "selected" : ""}>piece</option>
            </select>
          </div>
          <div class="field grow"><label class="label">Rate (₹) *</label>
            <input class="input" id="imRate" type="number" min="0" step="1" value="${Number(it.rate) || 0}">
          </div>
        </div>
        <div class="field">
          <label class="label">Photo (optional)</label>
          <input class="input" id="imPhoto" type="file" accept="image/*" capture="environment">
          <p class="muted mt8">Photo apne aap chhoti ho jayegi. Photo na ho to customer ko icon dikhega.</p>
          <div id="imPreview" class="mt8">${it.image_url ? `<img src="${esc(it.image_url)}" style="width:70px;height:70px;object-fit:cover;border-radius:10px">` : ""}</div>
        </div>
        <div id="imErr" class="err-box hidden"></div>
        <div class="row">
          <button type="button" class="btn btn-primary grow" id="saveItemBtn">${isEdit ? "Save karo" : "Add karo"}</button>
          <button type="button" class="btn" id="cancelModalBtn">Cancel</button>
        </div>
      </div>
    </div>`;

  const kindSel = $("imKind");
  const unitSel = $("imUnit");
  function syncUnits() {
    if (kindSel.value === "packet") {
      unitSel.value = "piece";
      unitSel.disabled = true;
    } else {
      unitSel.disabled = false;
      if (unitSel.value === "piece") unitSel.value = "kg";
    }
  }
  syncUnits();
  kindSel.onchange = syncUnits;

  $("closeModal").onclick = closeModal;
  $("cancelModalBtn").onclick = closeModal;
  $("itemModal").addEventListener("click", (e) => { if (e.target.id === "itemModal") closeModal(); });

  $("imPhoto").onchange = (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const url = URL.createObjectURL(f);
    $("imPreview").innerHTML = `<img src="${url}" style="width:70px;height:70px;object-fit:cover;border-radius:10px">`;
  };

  $("saveItemBtn").onclick = () => saveItemModal(isEdit ? it : null);
}

function closeModal() {
  $("modalRoot").innerHTML = "";
}

async function saveItemModal(existing) {
  const errBox = $("imErr");
  errBox.classList.add("hidden");
  const name_hi = $("imHi").value.trim();
  const name_en = $("imEn").value.trim();
  const category = $("imCat").value;
  const kind = $("imKind").value;
  const unit = kind === "packet" ? "piece" : $("imUnit").value;
  const rate = Number($("imRate").value);
  const file = $("imPhoto").files?.[0];

  if (name_hi.length < 1 && name_en.length < 1) return modalErr("Item ka naam likho.");
  if (!isFinite(rate) || rate < 0) return modalErr("Sahi rate daalo.");

  const btn = $("saveItemBtn");
  btn.disabled = true;
  btn.textContent = "Save ho raha hai...";

  try {
    let image_url = existing?.image_url ?? null;
    if (file) {
      image_url = await uploadPhoto(file);
    }

    const payload = {
      shop_id: state.shop.id,
      name_hi: name_hi || name_en,
      name_en: name_en || name_hi,
      category,
      kind,
      unit,
      rate,
      image_url,
      is_active: true,
    };

    if (existing) {
      const { data, error } = await sb.from("shop_items").update(payload).eq("id", existing.id).select("*").single();
      if (error) throw error;
      const idx = state.shopItems.findIndex((s) => s.id === existing.id);
      if (idx >= 0) state.shopItems[idx] = data;
      toast("Item save ho gaya ✓");
    } else {
      const { data, error } = await sb.from("shop_items").insert(payload).select("*").single();
      if (error) throw error;
      state.shopItems.push(data);
      toast("Naya item add ho gaya ✓");
    }
    closeModal();
    renderItemsTab();
  } catch (e) {
    console.error(e);
    modalErr("Save nahi hua: " + (e?.message || "dobara try karo"));
    btn.disabled = false;
    btn.textContent = existing ? "Save karo" : "Add karo";
  }
}

function modalErr(msg) {
  const errBox = $("imErr");
  if (!errBox) return toast(msg);
  errBox.textContent = msg;
  errBox.classList.remove("hidden");
}

function compressImage(file, maxSize = 700, quality = 0.75) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      let w = img.naturalWidth;
      let h = img.naturalHeight;
      if (w > h && w > maxSize) { h = Math.round((h * maxSize) / w); w = maxSize; }
      else if (h >= w && h > maxSize) { w = Math.round((w * maxSize) / h); h = maxSize; }
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      c.getContext("2d").drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      c.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Photo chhoti nahi hui")), "image/jpeg", quality);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Photo padhi nahi gayi")); };
    img.src = url;
  });
}

async function uploadPhoto(file) {
  const blob = await compressImage(file);
  const path = `${state.shop.id}/${crypto.randomUUID()}.jpg`;
  const { error } = await sb.storage.from("item-images").upload(path, blob, {
    contentType: "image/jpeg",
    upsert: false,
  });
  if (error) throw new Error("Photo upload nahi hui. Storage check karo.");
  const { data } = sb.storage.from("item-images").getPublicUrl(path);
  return data.publicUrl;
}

// ============================================================
// SALES TAB
// ============================================================
async function loadSales() {
  const pane = $("tab-sales");
  const today = istTodayStr();
  if (!state.salesDate) state.salesDate = today;

  pane.innerHTML = `
    <div id="todaySales"><div class="card"><div class="muted">Aaj ki sales load ho rahi hai...</div></div></div>
    <div class="card mt12">
      <h3 style="font-size:15px">Date wise sales</h3>
      <input class="input" type="date" id="salesDateInput" value="${esc(state.salesDate)}" max="${today}">
    </div>
    <div id="dateSales" class="mt12"></div>
  `;

  $("salesDateInput").onchange = (e) => {
    state.salesDate = e.target.value || today;
    loadSalesForDate(state.salesDate);
  };

  loadSalesForDate(today, $("todaySales"), true);
  if (state.salesDate !== today) loadSalesForDate(state.salesDate, $("dateSales"));
  else $("dateSales").innerHTML = `<div class="empty">Upar wali date badlo aur purane din ki sales dekho.</div>`;
}

async function fetchDaySales(dateStr) {
  const start = new Date(`${dateStr}T00:00:00+05:30`).toISOString();
  const end = new Date(new Date(`${dateStr}T00:00:00+05:30`).getTime() + 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await sb
    .from("orders")
    .select("id, order_no, customer_name, total, created_at")
    .eq("shop_id", state.shop.id)
    .eq("status", "accepted")
    .gte("created_at", start)
    .lt("created_at", end)
    .order("created_at", { ascending: false });
  if (error) throw error;
  const orders = data || [];
  const total = orders.reduce((s, o) => s + Number(o.total || 0), 0);
  return { orders, total };
}

async function loadSalesForDate(dateStr, targetEl, isToday = false) {
  const el = targetEl || $("dateSales");
  if (isToday) {
    el.innerHTML = `<div class="card"><div class="muted">Aaj ki sales load ho rahi hai...</div></div>`;
  } else {
    el.innerHTML = `<div class="card"><div class="muted">Sales load ho rahi hai...</div></div>`;
  }
  try {
    const { orders, total } = await fetchDaySales(dateStr);
    const listHtml = orders.length
      ? orders.map((o) => `
          <div class="item-row" style="margin-bottom:6px">
            <div class="info">
              <div class="nm">#${String(o.order_no).padStart(3, "0")} · ${esc(o.customer_name)}</div>
              <div class="sub">${esc(formatIST(o.created_at))}</div>
            </div>
            <strong>${money(o.total)}</strong>
          </div>`).join("")
      : `<div class="empty">Is din koi accepted order nahi.</div>`;

    el.innerHTML = `
      <div class="card ${isToday ? "" : "mt12"}">
        <div class="stat-grid">
          <div class="stat-card" style="box-shadow:none;padding:0">
            <div class="num">${money(total)}</div>
            <div class="lbl">${isToday ? "Aaj ki sales" : "Sales (" + esc(dateStr) + ")"}</div>
          </div>
          <div class="stat-card" style="box-shadow:none;padding:0">
            <div class="num">${orders.length}</div>
            <div class="lbl">Orders</div>
          </div>
        </div>
      </div>
      <div class="mt12">${listHtml}</div>`;
  } catch (e) {
    console.error(e);
    el.innerHTML = `<div class="err-box">Sales load nahi hui. Internet check karo.</div>`;
  }
}

// ============================================================
// SHOP TAB (Open/Closed + auto time + password)
// ============================================================
function renderShopTab() {
  const pane = $("tab-shop");
  const open = isShopOpenNow(state.shop);
  const s = state.shop;
  pane.innerHTML = `
    <div class="card mb12">
      <button type="button" class="open-btn ${open ? "is-open" : "is-closed"}" id="openToggleBtn">
        <span class="big">${open ? "✅ Dukaan KHULI hai" : "🔒 Dukaan BAND hai"}</span>
        <span class="small">${open ? "Dabao to band ho jayegi" : "Dabao to khul jayegi"}</span>
      </button>
      ${s.auto_time ? `<p class="muted mt8 center">Auto time ON hai (${esc(s.open_time)} se ${esc(s.close_time)}, India time)</p>` : ""}
    </div>

    <div class="card mb12">
      <h3 style="font-size:15px">Auto Open / Close time (India time)</h3>
      <p class="muted">Isse dukaan roz apne aap khul jaayegi aur band ho jaayegi.</p>
      <label class="row mb12" style="cursor:pointer">
        <input type="checkbox" id="autoTimeChk" ${s.auto_time ? "checked" : ""}> Auto time chalu karo
      </label>
      <div class="row">
        <div class="field grow"><label class="label">Khulne ka time</label><input class="input" type="time" id="openTimeInput" value="${esc(s.open_time)}"></div>
        <div class="field grow"><label class="label">Band hone ka time</label><input class="input" type="time" id="closeTimeInput" value="${esc(s.close_time)}"></div>
      </div>
      <button type="button" class="btn btn-primary btn-block" id="saveTimeBtn">Time save karo</button>
    </div>

    <div class="card">
      <h3 style="font-size:15px">Password badlo</h3>
      <div class="field"><label class="label">Naya password (min 6 letter)</label><input class="input" type="password" id="chgPass1" autocomplete="new-password"></div>
      <div class="field"><label class="label">Dobara likho</label><input class="input" type="password" id="chgPass2" autocomplete="new-password"></div>
      <div id="chgErr" class="err-box hidden"></div>
      <button type="button" class="btn btn-outline btn-block" id="chgPassBtn">Password save karo</button>
    </div>
  `;

  $("openToggleBtn").onclick = async () => {
    const newVal = !state.shop.is_open;
    try {
      const { error } = await sb.from("shops").update({ is_open: newVal }).eq("id", state.shop.id);
      if (error) throw error;
      state.shop.is_open = newVal;
      renderTop();
      renderShopTab();
      toast(newVal ? "Dukaan khul gayi ✓" : "Dukaan band ho gayi");
    } catch (e) {
      console.error(e);
      toast("Nahi ho paya. Dobara try karo.");
    }
  };

  $("saveTimeBtn").onclick = async () => {
    const auto_time = $("autoTimeChk").checked;
    const open_time = $("openTimeInput").value || "08:00";
    const close_time = $("closeTimeInput").value || "21:00";
    try {
      const { error } = await sb
        .from("shops")
        .update({ auto_time, open_time, close_time })
        .eq("id", state.shop.id);
      if (error) throw error;
      state.shop.auto_time = auto_time;
      state.shop.open_time = open_time;
      state.shop.close_time = close_time;
      renderTop();
      renderShopTab();
      toast("Time save ho gaya ✓");
    } catch (e) {
      console.error(e);
      toast("Time save nahi hua.");
    }
  };

  $("chgPassBtn").onclick = async () => {
    const errBox = $("chgErr");
    errBox.classList.add("hidden");
    const p1 = $("chgPass1").value;
    const p2 = $("chgPass2").value;
    if (p1.length < 6) { errBox.textContent = "Password kam se kam 6 letter ka ho."; errBox.classList.remove("hidden"); return; }
    if (p1 !== p2) { errBox.textContent = "Dono password same nahi hain."; errBox.classList.remove("hidden"); return; }
    try {
      const { error } = await sb.auth.updateUser({ password: p1 });
      if (error) throw error;
      $("chgPass1").value = "";
      $("chgPass2").value = "";
      toast("Password badal gaya ✓");
    } catch (e) {
      console.error(e);
      errBox.textContent = authErrorMsg(e);
      errBox.classList.remove("hidden");
    }
  };
}

// ============================================================
// QR TAB
// ============================================================
function renderQrTab() {
  const pane = $("tab-qr");
  const link = customerLink(state.shop.shop_code);
  pane.innerHTML = `
    <div class="qr-box">
      <h3 style="font-size:16px;margin-bottom:2px">${esc(state.shop.name)}</h3>
      <p class="muted">Customer ye QR scan karke menu kholega</p>
      <div id="qrCanvas" class="mt12 qr-holder"></div>
      <div class="link-box mt12"><span class="grow">${esc(link)}</span></div>
      <div class="row mt12">
        <button type="button" class="btn btn-primary grow" id="copyLinkBtn">🔗 Link copy</button>
        <button type="button" class="btn btn-outline grow" id="downloadQrBtn">⬇️ QR download</button>
      </div>
      <p class="muted mt12">Shop code: <strong>${esc(state.shop.shop_code)}</strong></p>
    </div>
  `;

  try {
    drawQR($("qrCanvas"), link);
  } catch (e) {
    console.error(e);
    toast("QR nahi bana. Internet check karo.");
  }

  $("copyLinkBtn").onclick = async () => {
    try { await navigator.clipboard.writeText(link); toast("Link copy ho gaya ✓"); }
    catch { toast("Copy nahi hua. Link ko dabaye rakh kar copy karo."); }
  };

  $("downloadQrBtn").onclick = () => {
    try {
      const canvas = $("qrCanvas").querySelector("canvas");
      if (!canvas) throw new Error("QR nahi mila");
      const a = document.createElement("a");
      a.href = canvas.toDataURL("image/png");
      a.download = `qr-${state.shop.shop_code}.png`;
      a.click();
    } catch {
      toast("Download nahi hua. QR pe long press karke save karo.");
    }
  };
}
