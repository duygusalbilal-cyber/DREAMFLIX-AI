import { store } from "./store.js";
import { genreName } from "./catalog.js";

export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export function fmtTime(sec) {
  sec = Math.max(0, Math.floor(sec || 0));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
}
export function fmtDuration(sec) {
  const m = Math.round(sec / 60);
  return m >= 60 ? `${Math.floor(m / 60)} sa ${m % 60} dk` : `${m} dk`;
}

export const icons = {
  play: '<svg viewBox="0 0 24 24"><path d="M7 4.5v15l13-7.5z"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><rect x="6" y="4.5" width="4" height="15" rx="1"/><rect x="14" y="4.5" width="4" height="15" rx="1"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="m5 12 5 5 9-11"/></svg>',
  heart: '<svg viewBox="0 0 24 24"><path d="M12 20s-7-4.4-9-9.2C1.6 7.3 4 4 7.3 4c2 0 3.6 1.1 4.7 2.7C13.1 5.1 14.7 4 16.7 4 20 4 22.4 7.3 21 10.8 19 15.6 12 20 12 20z"/></svg>',
  share: '<svg viewBox="0 0 24 24"><path d="M12 3v13M7 8l5-5 5 5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/></svg>',
  info: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
  close: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  rew: '<svg viewBox="0 0 24 24"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><text x="12" y="15.5" font-size="7" text-anchor="middle" fill="currentColor" stroke="none" font-weight="700">10</text></svg>',
  fwd: '<svg viewBox="0 0 24 24"><path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/><text x="12" y="15.5" font-size="7" text-anchor="middle" fill="currentColor" stroke="none" font-weight="700">10</text></svg>',
  vol: '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>',
  mute: '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="m17 9 5 6M22 9l-5 6"/></svg>',
  full: '<svg viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
  exitFull: '<svg viewBox="0 0 24 24"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>',
  gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  cc: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 10.5a2 2 0 1 0 0 3M17 10.5a2 2 0 1 0 0 3"/></svg>',
  pip: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><rect x="12" y="11" width="7" height="6" rx="1" fill="currentColor"/></svg>',
  spark: '<svg viewBox="0 0 24 24"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/></svg>'
};

let toastTimer;
export function toast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
}

export function imgTag(t, kind = "backdrop") {
  const src = t[kind] || t.backdrop || t.poster;
  const fb = t[kind + "Fallback"] || "";
  return `<img src="${esc(src)}" data-fb="${esc(fb)}" alt="" loading="lazy" decoding="async" onerror="if(this.dataset.fb&&!this.src.endsWith(this.dataset.fb)){this.src=this.dataset.fb}else{this.replaceWith(Object.assign(document.createElement('div'),{className:'fallback'}))}" />`;
}
// CSS arka planı: AI görseli yoksa yedek çizim görünür
export const bgImage = (t, extra = "") => [`url("${t.backdrop}")`, t.backdropFallback ? `url("${t.backdropFallback}")` : "", extra].filter(Boolean).join(", ");

export function card(t, { poster = false } = {}) {
  const p = store.getProgress(t.id);
  const pct = p && !p.done && p.d ? Math.min(100, (p.t / p.d) * 100) : 0;
  const meta = [t.year, t.genres.slice(0, 2).map(genreName).join(" · ")].filter(Boolean).join(" • ");
  return `<a class="card${poster ? " poster" : ""}" href="#/yapim/${esc(t.id)}" aria-label="${esc(t.title)}">
    ${imgTag(t, poster ? "poster" : "backdrop")}
    ${t.ai ? `<span class="tag ai">${t.seriesFile ? `AI DİZİ · ${t.episodes} BÖL` : "AI YAPIM"}</span>` : ""}
    <div class="cap"><b>${esc(t.title)}</b><span>${esc(meta)}</span></div>
    ${pct ? `<div class="progress"><i style="width:${pct.toFixed(1)}%"></i></div>` : ""}
  </a>`;
}

export function row(title, items, { poster = false, more = "", ranked = false } = {}) {
  if (!items.length) return "";
  const inner = ranked
    ? items.slice(0, 10).map((t, i) => `<div class="rank"><span class="num">${i + 1}</span>${card(t, { poster: true })}</div>`).join("")
    : items.map((t) => card(t, { poster })).join("");
  return `<section class="row">
    <div class="row-head"><h2>${esc(title)}</h2>${more ? `<a href="${more}">Tümü</a>` : ""}</div>
    <div class="rail${poster || ranked ? " posters" : ""}">${inner}</div>
  </section>`;
}

export function requireLogin(msg = "Bu özellik için giriş yapmalısın.") {
  if (store.user) return true;
  toast(msg);
  location.hash = `#/hesap?r=${encodeURIComponent(location.hash.slice(1) || "/")}`;
  return false;
}

export async function shareTitle(t) {
  const url = `${location.origin}${location.pathname}#/yapim/${t.id}`;
  const data = { title: `${t.title} — DREAMFLIX AI`, text: t.synopsis, url };
  try {
    if (navigator.share) { await navigator.share(data); return; }
    await navigator.clipboard.writeText(url);
    toast("Bağlantı kopyalandı");
  } catch (e) { if (e?.name !== "AbortError") toast("Paylaşılamadı"); }
}

export const watchHref = (t) => (t.seriesFile ? `#/dizi/${t.id}` : `#/izle/${t.id}`);
