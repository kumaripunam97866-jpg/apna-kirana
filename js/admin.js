// ============================================================
// Admin page (platform maalik)
// Abhi sirf Kirana active hai. Restaurant/Hotel "jald aa raha hai".
// ============================================================

import {
  sb, isConfigured, CATEGORY_HI, CATEGORY_EMOJI, CATEGORIES, money, esc,
  formatIST, toast, drawQR, customerLink, authErrorMsg, waLink,
} from "./common.js";

const $ = (id) => document.getElementById(id);

const state = {
  user: null,
  view: "dashboard",     // dashboard | kirana | add | list | manage | catalog
  kiranaMode: "total",   // total | recent
  shops: [],
  catalog: [],
  listSearch: "",
  listFilter: "all",
  manageShopId: null,
  addFormTouched: false,
};

// ============================================================
// INIT / AUTH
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
  $("logoutBtn").onclick = doLogout;

  document.querySelectorAll(".side-link[data-nav]").forEach((b) => {
    b.onclick = () => {
      if (b.dataset.nav === "dashboard") go("dashboard");
      if (b.dataset.nav === "catalog") go("catalog");
    };
  });

  try {
    const { data: { session } } = await sb.auth.getSession();
    if (session?.user) await routeUser(session.user);
    else showLogin();
  } catch (e) {
    console.error(e);
    showLogin();
  }
}

function showLogin() {
  $("loading").classList.add("hidden");
  $("adminShell").classList.add("hidden");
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
  $("adminShell").classList.add("hidden");

  const { data: profile, error } = await sb
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  if (error || !profile || profile.role !== "admin") {
    await sb.auth.signOut();
    showLogin();
    $("loginErr").textContent = "Ye admin ka login nahi hai.";
    $("loginErr").classList.remove("hidden");
    return;
  }

  // Data load
  await loadShops();
  await loadCatalog();

  $("loading").classList.add("hidden");
  $("adminShell").classList.remove("hidden");
  go("dashboard");
}

async function doLogout() {
  try { await sb.auth.signOut(); } catch { /* ignore */ }
  location.reload();
}

async function loadShops() {
  const { data, error } = await sb
    .from("shops")
    .select("id, name, type, shop_code, owner_name, owner_email, phone, status, is_open, auto_time, open_time, close_time, created_at")
    .eq("type", "kirana")
    .order("created_at", { ascending: false });
  if (error) throw error;
  state.shops = data || [];
}

async function loadCatalog() {
  const { data, error } = await sb
    .from("catalog_items")
    .select("id, category, name_hi, name_en, kind, unit, default_rate")
    .order("category")
    .order("name_en");
  if (error) throw error;
  state.catalog = data || [];
}

function recentShops() {
  const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
  return state.shops.filter((s) => new Date(s.created_at).getTime() >= cutoff);
}

// ============================================================
// NAVIGATION
// ============================================================
function go(view) {
  state.view = view;
  document.querySelectorAll(".side-link[data-nav]").forEach((b) => {
    b.classList.toggle("active", b.dataset.nav === view || (b.dataset.nav === "dashboard" && view === "kirana"));
  });
  render();
  window.scrollTo(0, 0);
}

function render() {
  const v = $("view");
  if (state.view === "dashboard") v.innerHTML = viewDashboard();
  else if (state.view === "kirana") v.innerHTML = viewKirana();
  else if (state.view === "add") v.innerHTML = viewAddShop();
  else if (state.view === "list") v.innerHTML = viewShopList();
  else if (state.view === "manage") v.innerHTML = viewManageShop();
  else if (state.view === "catalog") v.innerHTML = viewCatalog();

  bindViewEvents();
}

// ============================================================
// DASHBOARD
// ============================================================
function viewDashboard() {
  const total = state.shops.length;
  const active = state.shops.filter((s) => s.status === "active").length;
  return `
    <div class="admin-top">
      <h1>Dashboard</h1>
    </div>
    <p class="muted mb16">Category chuno. Abhi sirf Kirana chalu hai.</p>

    <div class="cat-grid">
      <button type="button" class="cat-card" data-go="kirana">
        <div class="cat-emoji">🛒</div>
        <div class="cat-name">Kirana / Shops</div>
        <div class="cat-desc">${total} dukaan · ${active} active</div>
        <div class="cat-foot">
          <span class="badge badge-green">Active</span>
          <span class="badge badge-purple">Chalu hai →</span>
        </div>
      </button>

      <button type="button" class="cat-card locked" data-locked="Restaurant">
        <div class="cat-emoji">🍽️</div>
        <div class="cat-name">Restaurant</div>
        <div class="cat-desc">Alag kaam hoga, baad me banega</div>
        <div class="cat-foot"><span class="badge badge-amber">Jald aa raha hai</span></div>
      </button>

      <button type="button" class="cat-card locked" data-locked="Hotel">
        <div class="cat-emoji">🏨</div>
        <div class="cat-name">Hotel</div>
        <div class="cat-desc">Alag kaam hoga, baad me banega</div>
        <div class="cat-foot"><span class="badge badge-amber">Jald aa raha hai</span></div>
      </button>

      <button type="button" class="cat-card locked" data-locked="aur category">
        <div class="cat-emoji">➕</div>
        <div class="cat-name">Aur category</div>
        <div class="cat-desc">Nayi category baad me add hogi</div>
        <div class="cat-foot"><span class="badge badge-gray">Jald aa raha hai</span></div>
      </button>
    </div>
  `;
}

// ============================================================
// KIRANA PAGE (4 options)
// ============================================================
function viewKirana() {
  const total = state.shops.length;
  const active = state.shops.filter((s) => s.status === "active").length;
  const suspended = total - active;
  const recent = recentShops().length;

  return `
    <div class="admin-top">
      <h1>🛒 Kirana / Shops</h1>
      <button type="button" class="btn btn-sm" data-go="dashboard">← Dashboard</button>
    </div>

    <div class="option-grid">
      <button type="button" class="option-card" data-kirana="add">
        <div class="opt-ico">➕</div>
        <div>
          <div class="opt-title">Add New</div>
          <div class="opt-sub">Nayi dukaan banao</div>
        </div>
      </button>

      <button type="button" class="option-card" data-kirana="total">
        <div class="opt-ico">🏪</div>
        <div>
          <div class="opt-title">Total Shops</div>
          <div class="opt-sub">${total} dukaan — poori list dekho</div>
        </div>
      </button>

      <button type="button" class="option-card" data-kirana="recent">
        <div class="opt-ico">🆕</div>
        <div>
          <div class="opt-title">Recent</div>
          <div class="opt-sub">Last 30 days: ${recent} dukaan</div>
        </div>
      </button>

      <button type="button" class="option-card" data-kirana="status">
        <div class="opt-ico">📊</div>
        <div>
          <div class="opt-title">Status</div>
          <div class="opt-sub">${active} Active · ${suspended} Suspended</div>
        </div>
      </button>
    </div>
  `;
}

// ============================================================
// ADD NEW SHOP
// ============================================================
function viewAddShop() {
  return `
    <div class="admin-top">
      <h1>➕ Nayi Kirana Dukaan</h1>
      <button type="button" class="btn btn-sm" data-kirana="back">← Kirana</button>
    </div>

    <div class="card" style="max-width:560px">
      <div id="addResult"></div>
      <div id="addFormBox">
        <div class="field">
          <label class="label" for="shName">Dukaan ka naam *</label>
          <input class="input" id="shName" type="text" maxlength="60" placeholder="jaise: Sharma Kirana Store">
        </div>
        <div class="field">
          <label class="label" for="shOwnerName">Dukaandaar ka naam (optional)</label>
          <input class="input" id="shOwnerName" type="text" maxlength="60" placeholder="jaise: Rakesh Sharma">
        </div>
        <div class="field">
          <label class="label" for="shEmail">Owner email (login ke liye) *</label>
          <input class="input" id="shEmail" type="email" placeholder="rakesh@email.com">
        </div>
        <div class="field">
          <label class="label" for="shPhone">Phone (optional)</label>
          <input class="input" id="shPhone" type="tel" inputmode="numeric" maxlength="10" placeholder="9876543210">
        </div>
        <div class="field">
          <label class="label" for="shCode">Shop code (link/QR me jayega) *</label>
          <input class="input" id="shCode" type="text" maxlength="30" placeholder="sharma-kirana">
          <p class="muted mt8">Sirf chhote English letter, number aur '-'. Link: ?shop=sharma-kirana</p>
        </div>
        <div id="addErr" class="err-box hidden"></div>
        <button type="button" class="btn btn-primary btn-lg btn-block" id="createShopBtn">Dukaan banao</button>
        <p class="muted mt12">Dukaan banne par shopkeeper ka temporary password milega. Wo pehli baar login karte hi naya password set karega.</p>
      </div>
    </div>
  `;
}

function slugCode(name) {
  const s = String(name || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 30);
  return s;
}

async function createShop() {
  const errBox = $("addErr");
  errBox.classList.add("hidden");

  const name = $("shName").value.trim();
  const owner_name = $("shOwnerName").value.trim();
  let owner_email = $("shEmail").value.trim().toLowerCase();
  const phone = $("shPhone").value.replace(/\D/g, "");
  let shop_code = slugCode($("shCode").value) || slugCode(name);
  if (!shop_code) shop_code = "shop-" + Math.random().toString(36).slice(2, 8);

  if (name.length < 2) return addErr("Dukaan ka naam likho.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(owner_email)) return addErr("Sahi owner email likho.");
  if (shop_code.length < 3) return addErr("Shop code kam se kam 3 letter ka ho (chhote English letter/number).");
  if (phone && phone.length !== 10) return addErr("Phone 10 digit ka ho ya khali chhodo.");

  const btn = $("createShopBtn");
  btn.disabled = true;
  btn.textContent = "Dukaan ban rahi hai...";

  try {
    const { data, error } = await sb.functions.invoke("create-shopkeeper", {
      body: { action: "create", name, owner_name, owner_email, phone, shop_code },
    });

    if (error) {
      let msg = "Dukaan nahi ban payi.";
      try {
        const body = await error.context?.json?.();
        if (body?.error) msg = body.error;
      } catch { /* ignore */ }
      return addErr(msg);
    }
    if (data?.error) return addErr(data.error);

    // Success
    await loadShops();
    showTempPassword({
      title: "✅ Dukaan ban gayi!",
      shop: data.shop,
      email: data.owner_email,
      password: data.temp_password,
      phone,
    });
  } catch (e) {
    console.error(e);
    addErr("Internet check karo ya Edge Function deploy hui hai ya nahi wo dekho.");
  } finally {
    if ($("createShopBtn")) {
      btn.disabled = false;
      btn.textContent = "Dukaan banao";
    }
  }
}

function addErr(msg) {
  const errBox = $("addErr");
  if (!errBox) return toast(msg);
  errBox.textContent = msg;
  errBox.classList.remove("hidden");
}

function showTempPassword({ title, shop, email, password, phone }) {
  const formBox = $("addFormBox");
  const result = $("addResult");
  if (formBox) formBox.classList.add("hidden");
  if (!result) return;

  result.innerHTML = `
    <h2 style="margin-bottom:4px">${esc(title)}</h2>
    <p class="muted">${esc(shop.name)} · code: <strong>${esc(shop.shop_code)}</strong></p>
    <div class="temp-pass">
      <small>Shopkeeper ka login</small>
      <div class="mail">${esc(email)}</div>
      <small style="margin-top:10px">Temporary Password</small>
      <div class="pass" id="tempPassText">${esc(password)}</div>
    </div>
    <button type="button" class="btn btn-primary btn-block" id="copyPassBtn">📋 Email + Password copy karo</button>
    <a class="btn btn-outline btn-block mt8" href="${esc(waLink(phone, `Dukaan: ${shop.name}\nShop code: ${shop.shop_code}\nLogin email: ${email}\nTemporary password: ${password}\n\nPehli baar login karke naya password set karna hai.\nCustomer link: ${customerLink(shop.shop_code)}`))}" target="_blank" rel="noopener">💬 WhatsApp pe bhej do</a>
    <p class="note-box">Ye password shopkeeper ko WhatsApp pe bhej do. Pehli baar login karte hi wo naya password set karega.</p>
    <div class="row mt12">
      <button type="button" class="btn grow" data-kirana="total">Dukaanein dekho</button>
      <button type="button" class="btn btn-outline grow" data-kirana="add">Aur dukaan banao</button>
    </div>
  `;

  $("copyPassBtn").onclick = async () => {
    const txt = `Dukaan: ${shop.name}\nShop code: ${shop.shop_code}\nLogin email: ${email}\nTemporary password: ${password}\n\nPehli baar login karke naya password set karna hai.`;
    try { await navigator.clipboard.writeText(txt); toast("Copy ho gaya ✓"); }
    catch { toast("Copy nahi hua. Password likh lo."); }
  };

  bindViewEvents();
}

// ============================================================
// SHOPS LIST (total / recent / status)
// ============================================================
function viewShopList() {
  const mode = state.kiranaMode;
  const base = mode === "recent" ? recentShops() : state.shops;

  let list = base;
  if (state.listFilter !== "all") {
    list = list.filter((s) => s.status === state.listFilter);
  }
  if (state.listSearch) {
    const q = state.listSearch.toLowerCase();
    list = list.filter((s) =>
      `${s.name} ${s.shop_code} ${s.owner_email} ${s.owner_name || ""} ${s.phone || ""}`.toLowerCase().includes(q)
    );
  }

  const active = base.filter((s) => s.status === "active").length;
  const suspended = base.length - active;

  const title = mode === "recent" ? "🆕 Recent (last 30 days)" : "🏪 Total Shops";

  const cards = list.length
    ? list.map(renderShopCard).join("")
    : `<div class="empty"><div class="big">🏪</div>${mode === "recent" ? "Last 30 days me koi dukaan nahi." : "Abhi koi dukaan nahi. Add New se banao."}</div>`;

  return `
    <div class="admin-top">
      <h1>${title}</h1>
      <div class="row">
        <button type="button" class="btn btn-sm btn-primary" data-kirana="add">➕ Add New</button>
        <button type="button" class="btn btn-sm" data-kirana="back">← Kirana</button>
      </div>
    </div>

    <p class="muted">${base.length} dukaan (${active} active · ${suspended} suspended) — abhi ${list.length} dikh rahi hain.</p>

    <div class="row wrap mt12">
      <input class="input" id="shopSearch" style="max-width:280px" type="search" placeholder="Naam, code, email ya phone se khojo" value="${esc(state.listSearch)}">
      <div class="filter-row" style="margin:0">
        <button type="button" class="chip ${state.listFilter === "all" ? "active" : ""}" data-lfilter="all">Sab</button>
        <button type="button" class="chip ${state.listFilter === "active" ? "active" : ""}" data-lfilter="active">Active</button>
        <button type="button" class="chip ${state.listFilter === "suspended" ? "active" : ""}" data-lfilter="suspended">Suspended</button>
      </div>
    </div>

    <div class="mt16">${cards}</div>
  `;
}

function renderShopCard(s) {
  const link = customerLink(s.shop_code);
  return `
    <div class="card shop-card">
      <div class="sc-head">
        <div>
          <div class="sc-name">${esc(s.name)}</div>
          <div class="sc-meta">Code: <strong>${esc(s.shop_code)}</strong> · ${esc(s.owner_email)}</div>
          <div class="sc-meta">${s.phone ? "📞 " + esc(s.phone) + " · " : ""}Added: ${esc(formatIST(s.created_at, true))}</div>
        </div>
        <div class="row">
          <span class="badge badge-purple">🛒 Kirana</span>
          <span class="badge ${s.status === "active" ? "badge-green" : "badge-red"}">${s.status === "active" ? "Active" : "Suspended"}</span>
        </div>
      </div>
      <div class="sc-actions">
        <button type="button" class="btn btn-sm" data-copy-link="${esc(link)}">🔗 Link copy</button>
        <button type="button" class="btn btn-sm btn-primary" data-manage="${s.id}">⚙️ Manage</button>
      </div>
    </div>`;
}

// ============================================================
// MANAGE SHOP
// ============================================================
function viewManageShop() {
  const s = state.shops.find((x) => x.id === state.manageShopId);
  if (!s) return `<div class="err-box">Dukaan nahi mili.</div>`;
  const link = customerLink(s.shop_code);

  return `
    <div class="admin-top">
      <h1>⚙️ ${esc(s.name)}</h1>
      <button type="button" class="btn btn-sm" data-kirana="total">← Saari dukaanein</button>
    </div>

    <div class="card mb12">
      <div class="row-between wrap">
        <div>
          <div style="font-size:19px;font-weight:800">${esc(s.name)}</div>
          <div class="muted">${esc(s.shop_code)} · ${esc(s.owner_email)}</div>
        </div>
        <div class="row">
          <span class="badge badge-purple">🛒 Kirana</span>
          <span class="badge ${s.status === "active" ? "badge-green" : "badge-red"}">${s.status === "active" ? "Active" : "Suspended"}</span>
        </div>
      </div>

      <div class="stat-grid mt16">
        <div class="stat-card" style="box-shadow:none;border:1px solid var(--line)">
          <div class="num" id="statItems">…</div>
          <div class="lbl">Items dukaan me</div>
        </div>
        <div class="stat-card" style="box-shadow:none;border:1px solid var(--line)">
          <div class="num" id="statOrders">…</div>
          <div class="lbl">Total orders</div>
        </div>
      </div>
    </div>

    <div class="card mb12">
      <h3 style="font-size:15px">Dukaan ki jaankari</h3>
      <p><strong>Owner:</strong> ${esc(s.owner_name || "-")}</p>
      <p><strong>Email:</strong> ${esc(s.owner_email)}</p>
      <p><strong>Phone:</strong> ${esc(s.phone || "-")}</p>
      <p><strong>Banayi gayi:</strong> ${esc(formatIST(s.created_at, true))}</p>
      <p><strong>Khuli hai:</strong> ${s.is_open ? "Haan" : "Nahi (shopkeeper ne band ki hai)"}${s.auto_time ? ` · Auto: ${esc(s.open_time)}–${esc(s.close_time)}` : ""}</p>
    </div>

    <div class="card mb12">
      <h3 style="font-size:15px">Customer link aur QR</h3>
      <div class="link-box mb12"><span class="grow">${esc(link)}</span></div>
      <div class="row wrap">
        <button type="button" class="btn btn-sm" data-copy-link="${esc(link)}">🔗 Link copy</button>
        <button type="button" class="btn btn-sm" id="showQrBtn">🔳 QR dikhao</button>
        <button type="button" class="btn btn-sm" id="downloadQrBtn2">⬇️ QR download</button>
      </div>
      <div id="qrArea" class="qr-box mt12 hidden">
        <div id="qrCanvas" class="qr-holder"></div>
      </div>
    </div>

    <div class="card">
      <h3 style="font-size:15px">Actions</h3>
      <div id="manageResult"></div>
      <div class="row wrap">
        <button type="button" class="btn btn-outline" id="resetPassBtn">🔑 Password reset karo</button>
        ${
          s.status === "active"
            ? `<button type="button" class="btn btn-danger-outline" id="suspendBtn">🚫 Suspend karo</button>`
            : `<button type="button" class="btn btn-primary" id="unsuspendBtn">✅ Wapas chalu karo</button>`
        }
      </div>
      <p class="muted mt12">Suspend karne par customer dukaan nahi khol payega aur shopkeeper login nahi kar payega.</p>
    </div>
  `;
}

async function loadShopStats() {
  const s = state.shops.find((x) => x.id === state.manageShopId);
  if (!s) return;
  try {
    const { data, error } = await sb.rpc("get_shop_stats", { p_shop_id: s.id });
    if (error) throw error;
    if ($("statItems")) $("statItems").textContent = data?.item_count ?? "0";
    if ($("statOrders")) $("statOrders").textContent = data?.order_count ?? "0";
  } catch (e) {
    console.error(e);
    if ($("statItems")) $("statItems").textContent = "-";
    if ($("statOrders")) $("statOrders").textContent = "-";
  }
}

async function resetShopPassword() {
  const s = state.shops.find((x) => x.id === state.manageShopId);
  if (!s) return;
  if (!confirm("Naya temporary password bana dena hai? Purana password band ho jayega.")) return;

  const btn = $("resetPassBtn");
  btn.disabled = true;
  btn.textContent = "Reset ho raha hai...";
  try {
    const { data, error } = await sb.functions.invoke("create-shopkeeper", {
      body: { action: "reset", shop_id: s.id },
    });
    if (error) {
      let msg = "Password reset nahi hua.";
      try {
        const body = await error.context?.json?.();
        if (body?.error) msg = body.error;
      } catch { /* ignore */ }
      toast(msg);
      return;
    }
    if (data?.error) return toast(data.error);

    const result = $("manageResult");
    result.innerHTML = `
      <div class="temp-pass">
        <small>Naya temporary password (shopkeeper: ${esc(data.owner_email)})</small>
        <div class="pass">${esc(data.temp_password)}</div>
      </div>
      <button type="button" class="btn btn-sm mb12" id="copyResetPass">📋 Copy karo</button>
      <a class="btn btn-outline btn-sm mb12" href="${esc(waLink(s.phone, `Dukaan: ${s.name}\nLogin email: ${data.owner_email}\nNaya temporary password: ${data.temp_password}\n\nPehli baar login karke naya password set karna hai.`))}" target="_blank" rel="noopener">💬 WhatsApp pe bhej do</a>
    `;
    $("copyResetPass").onclick = async () => {
      try { await navigator.clipboard.writeText(data.temp_password); toast("Copy ho gaya ✓"); }
      catch { toast("Copy nahi hua."); }
    };
    toast("Password reset ho gaya ✓");
  } catch (e) {
    console.error(e);
    toast("Internet check karo.");
  } finally {
    if ($("resetPassBtn")) { btn.disabled = false; btn.textContent = "🔑 Password reset karo"; }
  }
}

async function setShopStatus(status) {
  const s = state.shops.find((x) => x.id === state.manageShopId);
  if (!s) return;
  if (status === "suspended" && !confirm(`${s.name} ko suspend karna hai?`)) return;
  try {
    const { error } = await sb.from("shops").update({ status }).eq("id", s.id);
    if (error) throw error;
    s.status = status;
    toast(status === "active" ? "Dukaan wapas chalu ✓" : "Dukaan suspend ho gayi");
    render();
  } catch (e) {
    console.error(e);
    toast("Nahi ho paya.");
  }
}

// ============================================================
// CATALOG (common items)
// ============================================================
function viewCatalog() {
  const byCat = {};
  for (const c of state.catalog) {
    (byCat[c.category] ||= []).push(c);
  }
  let listHtml = "";
  for (const cat of CATEGORIES) {
    const items = byCat[cat];
    if (!items || !items.length) continue;
    listHtml += `<div class="c-cat-title mb8 mt16">${esc(CATEGORY_EMOJI[cat] || "📦")} ${esc(CATEGORY_HI[cat])} / ${esc(cat)} (${items.length})</div>`;
    listHtml += items.map(renderCatalogRow).join("");
  }
  if (!listHtml) listHtml = `<div class="empty">Catalog khali hai. Add karo.</div>`;

  return `
    <div class="admin-top">
      <h1>📒 Catalog (Common items)</h1>
      <button type="button" class="btn btn-sm btn-primary" id="addCatItemBtn">➕ Naya item</button>
    </div>
    <p class="muted mb12">Ye common list sabhi kirana dukaano ko dikhti hai. Shopkeeper apne yahan se tick karke rate daalta hai. Yahan badlav nayi dukaano par lagta hai.</p>
    <div id="catList">${listHtml}</div>
  `;
}

function renderCatalogRow(c) {
  const unitTxt = c.kind === "loose" ? (c.unit === "litre" ? "Loose (L)" : "Loose (kg)") : "Packet";
  return `
    <div class="item-row">
      <div class="info">
        <div class="nm">${esc(c.name_hi)} <span class="muted">/ ${esc(c.name_en)}</span></div>
        <div class="sub">${unitTxt} · Default: ${esc(money(c.default_rate))}${c.kind === "loose" ? "/" + (c.unit === "litre" ? "L" : "kg") : "/pc"}</div>
      </div>
      <button type="button" class="btn btn-sm" data-cat-edit="${c.id}">✏️</button>
      <button type="button" class="btn btn-sm btn-danger-outline" data-cat-del="${c.id}">🗑️</button>
    </div>`;
}

function openCatalogModal(item) {
  const isEdit = !!item;
  const c = item || { category: "Others", name_hi: "", name_en: "", kind: "packet", unit: "piece", default_rate: 0 };

  $("modalRoot").innerHTML = `
    <div class="modal-backdrop" id="catModal">
      <div class="modal">
        <div class="modal-head">
          <h3 style="margin:0">${isEdit ? "Catalog item edit karo" : "Naya catalog item"}</h3>
          <button type="button" class="btn btn-ghost btn-sm" id="closeCatModal">✕</button>
        </div>
        <div class="field"><label class="label">Naam (Hindi) *</label><input class="input" id="cmHi" value="${esc(c.name_hi)}" placeholder="जैसे: हल्दी"></div>
        <div class="field"><label class="label">Name (English) *</label><input class="input" id="cmEn" value="${esc(c.name_en)}" placeholder="e.g. Turmeric"></div>
        <div class="row">
          <div class="field grow"><label class="label">Category</label>
            <select class="input" id="cmCat">${CATEGORIES.map((x) => `<option value="${x}" ${c.category === x ? "selected" : ""}>${CATEGORY_HI[x]} / ${x}</option>`).join("")}</select>
          </div>
          <div class="field grow"><label class="label">Type</label>
            <select class="input" id="cmKind">
              <option value="loose" ${c.kind === "loose" ? "selected" : ""}>Loose</option>
              <option value="packet" ${c.kind === "packet" ? "selected" : ""}>Packet</option>
            </select>
          </div>
        </div>
        <div class="row">
          <div class="field grow"><label class="label">Unit</label>
            <select class="input" id="cmUnit">
              <option value="kg" ${c.unit === "kg" ? "selected" : ""}>kg</option>
              <option value="litre" ${c.unit === "litre" ? "selected" : ""}>litre</option>
              <option value="piece" ${c.unit === "piece" ? "selected" : ""}>piece</option>
            </select>
          </div>
          <div class="field grow"><label class="label">Default rate (₹) *</label>
            <input class="input" id="cmRate" type="number" min="0" step="1" value="${Number(c.default_rate) || 0}">
          </div>
        </div>
        <div id="cmErr" class="err-box hidden"></div>
        <div class="row">
          <button type="button" class="btn btn-primary grow" id="saveCatBtn">${isEdit ? "Save karo" : "Add karo"}</button>
          <button type="button" class="btn" id="cancelCatBtn">Cancel</button>
        </div>
      </div>
    </div>`;

  const kindSel = $("cmKind");
  const unitSel = $("cmUnit");
  function syncUnits() {
    if (kindSel.value === "packet") { unitSel.value = "piece"; unitSel.disabled = true; }
    else { unitSel.disabled = false; if (unitSel.value === "piece") unitSel.value = "kg"; }
  }
  syncUnits();
  kindSel.onchange = syncUnits;

  $("closeCatModal").onclick = closeModal;
  $("cancelCatBtn").onclick = closeModal;
  $("catModal").addEventListener("click", (e) => { if (e.target.id === "catModal") closeModal(); });
  $("saveCatBtn").onclick = () => saveCatalogModal(isEdit ? c : null);
}

function closeModal() {
  $("modalRoot").innerHTML = "";
}

async function saveCatalogModal(existing) {
  const errBox = $("cmErr");
  errBox.classList.add("hidden");
  const name_hi = $("cmHi").value.trim();
  const name_en = $("cmEn").value.trim();
  const category = $("cmCat").value;
  const kind = $("cmKind").value;
  const unit = kind === "packet" ? "piece" : $("cmUnit").value;
  const default_rate = Number($("cmRate").value);

  if (!name_hi && !name_en) return catErr("Naam likho.");
  if (!isFinite(default_rate) || default_rate < 0) return catErr("Sahi rate daalo.");

  const payload = { name_hi: name_hi || name_en, name_en: name_en || name_hi, category, kind, unit, default_rate };
  const btn = $("saveCatBtn");
  btn.disabled = true;
  btn.textContent = "Save ho raha hai...";

  try {
    if (existing) {
      const { error } = await sb.from("catalog_items").update(payload).eq("id", existing.id);
      if (error) throw error;
      toast("Save ho gaya ✓");
    } else {
      const { error } = await sb.from("catalog_items").insert(payload);
      if (error) throw error;
      toast("Catalog me add ho gaya ✓");
    }
    closeModal();
    await loadCatalog();
    render();
  } catch (e) {
    console.error(e);
    catErr("Save nahi hua: " + (e?.message || "dobara try karo"));
    btn.disabled = false;
    btn.textContent = existing ? "Save karo" : "Add karo";
  }
}

function catErr(msg) {
  const errBox = $("cmErr");
  if (!errBox) return toast(msg);
  errBox.textContent = msg;
  errBox.classList.remove("hidden");
}

async function deleteCatalogItem(id) {
  if (!confirm("Catalog se item hatana hai? Purani dukaano se ye apne aap nahi hatega.")) return;
  try {
    const { error } = await sb.from("catalog_items").delete().eq("id", id);
    if (error) throw error;
    await loadCatalog();
    toast("Item hat gaya");
    render();
  } catch (e) {
    console.error(e);
    toast("Nahi ho paya.");
  }
}

// ============================================================
// VIEW EVENTS
// ============================================================
function bindViewEvents() {
  const v = $("view");

  // Dashboard category cards
  v.querySelectorAll("[data-go]").forEach((el) => {
    el.onclick = () => go(el.dataset.go);
  });
  v.querySelectorAll("[data-locked]").forEach((el) => {
    el.onclick = () => toast(`${el.dataset.locked} abhi nahi bana. Jald aa raha hai.`);
  });

  // Kirana option cards + back buttons
  v.querySelectorAll("[data-kirana]").forEach((el) => {
    el.onclick = () => {
      const k = el.dataset.kirana;
      if (k === "add") {
        state.addFormTouched = false;
        state.view = "add";
        render();
      } else if (k === "total") {
        state.kiranaMode = "total";
        state.listFilter = "all";
        state.view = "list";
        render();
      } else if (k === "recent") {
        state.kiranaMode = "recent";
        state.listFilter = "all";
        state.view = "list";
        render();
      } else if (k === "status") {
        state.kiranaMode = "total";
        state.view = "list";
        render();
      } else if (k === "back") {
        go("kirana");
      }
    };
  });

  // Add shop form
  const nameInp = $("shName");
  const codeInp = $("shCode");
  if (nameInp && codeInp && !nameInp.dataset.bound) {
    nameInp.dataset.bound = "1";
    nameInp.addEventListener("input", () => {
      if (!state.addFormTouched) codeInp.value = slugCode(nameInp.value);
    });
    codeInp.addEventListener("input", () => {
      state.addFormTouched = codeInp.value.trim() !== "";
    });
  }
  const createBtn = $("createShopBtn");
  if (createBtn) createBtn.onclick = createShop;

  // List search + filters
  const searchInp = $("shopSearch");
  if (searchInp) {
    searchInp.oninput = () => {
      state.listSearch = searchInp.value.trim();
      const pos = searchInp.selectionStart;
      render();
      const again = $("shopSearch");
      if (again) { again.focus(); try { again.setSelectionRange(pos, pos); } catch { /* ignore */ } }
    };
  }
  v.querySelectorAll("[data-lfilter]").forEach((b) => {
    b.onclick = () => { state.listFilter = b.dataset.lfilter; render(); };
  });

  // Copy link
  v.querySelectorAll("[data-copy-link]").forEach((b) => {
    b.onclick = async () => {
      try { await navigator.clipboard.writeText(b.dataset.copyLink); toast("Link copy ho gaya ✓"); }
      catch { toast("Copy nahi hua."); }
    };
  });

  // Manage
  v.querySelectorAll("[data-manage]").forEach((b) => {
    b.onclick = () => {
      state.manageShopId = b.dataset.manage;
      state.view = "manage";
      render();
      loadShopStats();
    };
  });

  const showQrBtn = $("showQrBtn");
  if (showQrBtn) {
    showQrBtn.onclick = () => {
      const s = state.shops.find((x) => x.id === state.manageShopId);
      if (!s) return;
      $("qrArea").classList.remove("hidden");
      try {
        drawQR($("qrCanvas"), customerLink(s.shop_code));
      } catch (e) {
        console.error(e);
        toast("QR nahi bana. Internet check karo.");
      }
    };
  }
  const downloadQrBtn2 = $("downloadQrBtn2");
  if (downloadQrBtn2) {
    downloadQrBtn2.onclick = () => {
      const s = state.shops.find((x) => x.id === state.manageShopId);
      if (!s) return;
      try {
        $("qrArea").classList.remove("hidden");
        const canvas = drawQR($("qrCanvas"), customerLink(s.shop_code));
        const a = document.createElement("a");
        a.href = canvas.toDataURL("image/png");
        a.download = `qr-${s.shop_code}.png`;
        a.click();
      } catch (e) {
        console.error(e);
        toast("Download nahi hua. QR pe long press karke save karo.");
      }
    };
  }
  const resetPassBtn = $("resetPassBtn");
  if (resetPassBtn) resetPassBtn.onclick = resetShopPassword;
  const suspendBtn = $("suspendBtn");
  if (suspendBtn) suspendBtn.onclick = () => setShopStatus("suspended");
  const unsuspendBtn = $("unsuspendBtn");
  if (unsuspendBtn) unsuspendBtn.onclick = () => setShopStatus("active");

  // Catalog
  const addCatItemBtn = $("addCatItemBtn");
  if (addCatItemBtn) addCatItemBtn.onclick = () => openCatalogModal(null);
  v.querySelectorAll("[data-cat-edit]").forEach((b) => {
    b.onclick = () => {
      const c = state.catalog.find((x) => x.id === b.dataset.catEdit);
      if (c) openCatalogModal(c);
    };
  });
  v.querySelectorAll("[data-cat-del]").forEach((b) => {
    b.onclick = () => deleteCatalogItem(b.dataset.catDel);
  });
}

// PWA service worker registration
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  });
}

// PWA install button
let deferredInstallPromptAdmin = null;
const installAppBtnAdmin = document.getElementById("installAppBtn");
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredInstallPromptAdmin = e;
  if (installAppBtnAdmin) installAppBtnAdmin.classList.remove("hidden");
});
if (installAppBtnAdmin) {
  installAppBtnAdmin.addEventListener("click", async () => {
    if (!deferredInstallPromptAdmin) return;
    deferredInstallPromptAdmin.prompt();
    const { outcome } = await deferredInstallPromptAdmin.userChoice;
    deferredInstallPromptAdmin = null;
    installAppBtnAdmin.classList.add("hidden");
    if (outcome === "accepted") toast("App install ho gaya ✓");
  });
}
window.addEventListener("appinstalled", () => {
  deferredInstallPromptAdmin = null;
  if (installAppBtnAdmin) installAppBtnAdmin.classList.add("hidden");
});
