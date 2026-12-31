// ============================================================
// Common helpers - sabhi pages ye file use karte hain
// ============================================================

import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js";

export const isConfigured = () =>
  !!SUPABASE_URL &&
  !!SUPABASE_ANON_KEY &&
  !SUPABASE_URL.includes("YAHAN") &&
  !SUPABASE_ANON_KEY.includes("YAHAN");

export const sb = isConfigured() ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;

// ---------- Categories (naam dono bhasha me) ----------
export const CATEGORY_HI = {
  Dal: "दाल",
  Rice: "चावल",
  Flour: "आटा",
  "Oil & Ghee": "तेल और घी",
  "Sugar & Salt": "चीनी और नमक",
  Spices: "मसाला",
  Beverages: "पेय",
  "Dairy & Bakery": "दूध और बेकरी",
  Snacks: "नमकीन",
  Household: "घरेलू",
  "Personal Care": "पर्सनल केयर",
  Others: "अन्य",
};
export const CATEGORIES = Object.keys(CATEGORY_HI);

export const CATEGORY_EMOJI = {
  Dal: "🫘",
  Rice: "🍚",
  Flour: "🌾",
  "Oil & Ghee": "🛢️",
  "Sugar & Salt": "🧂",
  Spices: "🌶️",
  Beverages: "☕",
  "Dairy & Bakery": "🥛",
  Snacks: "🍪",
  Household: "🧽",
  "Personal Care": "🧴",
  Others: "📦",
};

// ---------- Price / quantity ----------
// Har item ka price UPAR wale poore rupee me (ceil). 20.1 -> 21, 49.5 -> 50
export function ceilPrice(rate, qty) {
  const raw = Number(rate) * Number(qty);
  return Math.ceil(Number(raw.toFixed(4)) - 1e-9);
}

export function money(n) {
  const v = Number(n) || 0;
  return "₹" + v.toLocaleString("en-IN", { maximumFractionDigits: 2 });
}

// qty ko sundar label me: 0.25 kg -> "250 g", 1.5 litre -> "1.5 L", 2 piece -> "2 pc"
export function qtyLabel(qty, unit) {
  const q = Number(qty);
  if (unit === "kg") {
    if (q < 1) return Math.round(q * 1000) + " g";
    return (Math.round(q * 100) / 100) + " kg";
  }
  if (unit === "litre") {
    if (q < 1) return Math.round(q * 1000) + " ml";
    return (Math.round(q * 100) / 100) + " L";
  }
  return q + " pc";
}

export function rateLabel(rate, unit) {
  const u = unit === "kg" ? "kg" : unit === "litre" ? "L" : "piece";
  return money(rate) + "/" + u;
}

// ---------- Safety: HTML me text dakhil karna ----------
export function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// ---------- India time (IST) ----------
export function istNowMinutes() {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(new Date());
    const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
    const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
    return h * 60 + m;
  } catch {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  }
}

export function hhmmToMinutes(str) {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(str || ""));
  if (!m) return 0;
  return Number(m[1]) * 60 + Number(m[2]);
}

export function istTodayStr() {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());
    const y = parts.find((p) => p.type === "year")?.value;
    const mo = parts.find((p) => p.type === "month")?.value;
    const d = parts.find((p) => p.type === "day")?.value;
    return `${y}-${mo}-${d}`;
  } catch {
    const d = new Date();
    return d.toISOString().slice(0, 10);
  }
}

export function formatIST(iso, withDate = false) {
  try {
    const opts = withDate
      ? { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true }
      : { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hour12: true };
    return new Date(iso).toLocaleString("en-IN", opts);
  } catch {
    return "";
  }
}

// Dukaan khuli hai? (status active + is_open + auto time)
export function isShopOpenNow(shop) {
  if (!shop) return false;
  if (shop.status && shop.status !== "active") return false;
  if (!shop.is_open) return false;
  if (shop.auto_time) {
    const now = istNowMinutes();
    const open = hhmmToMinutes(shop.open_time || "08:00");
    const close = hhmmToMinutes(shop.close_time || "21:00");
    if (open <= close) return now >= open && now < close;
    return now >= open || now < close;
  }
  return true;
}

// ---------- WhatsApp (free, sirf link) ----------
export function waLink(phone, text) {
  const digits = String(phone || "").replace(/\D/g, "");
  // India ka number: 10 digit -> 91 lagao
  const full = digits.length === 10 ? "91" + digits : digits;
  return `https://wa.me/${full}?text=${encodeURIComponent(text)}`;
}

// ---------- Chhota message (toast) ----------
let toastTimer = null;
export function toast(msg) {
  let el = document.getElementById("appToast");
  if (!el) {
    el = document.createElement("div");
    el.id = "appToast";
    el.className = "toast";
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
}

export function hideToast() {
  const el = document.getElementById("appToast");
  if (el) el.classList.remove("show");
}

// ---------- QR code (CDN library) ----------
export function customerLink(shopCode) {
  const base = location.origin + location.pathname.replace(/[^/]*$/, "");
  return `${base}?shop=${encodeURIComponent(shopCode)}`;
}

// container ke andar QR bana kar canvas return karta hai
export function drawQR(container, text, size = 240) {
  const QR = window.QRCode;
  if (!QR) throw new Error("QR library load nahi hui. Internet check karo.");
  container.innerHTML = "";
  new QR(container, {
    text: String(text),
    width: size,
    height: size,
    colorDark: "#111827",
    colorLight: "#ffffff",
    correctLevel: QR.CorrectLevel.M,
  });
  const canvas = container.querySelector("canvas");
  if (!canvas) throw new Error("QR canvas nahi bana.");
  return canvas;
}

// ---------- Supabase auth error ko simple bhasha me ----------
export function authErrorMsg(error) {
  const m = String(error?.message || error || "").toLowerCase();
  if (m.includes("invalid login")) return "Email ya password galat hai.";
  if (m.includes("email not confirmed")) return "Email confirm nahi hui.";
  if (m.includes("password")) return "Password kam se kam 6 letter ka ho.";
  if (m.includes("rate") || m.includes("too many")) return "Thodi der baad try karo.";
  return "Kuch galat hua. Dobara try karo.";
}
