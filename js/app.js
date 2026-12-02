// DREAMFLIX AI — uygulama girişi ve yönlendirici
import { store } from "./store.js";
import { loadCatalog } from "./catalog.js";
import { esc } from "./ui.js";
import * as home from "./views/home.js";
import * as detail from "./views/detail.js";
import * as watch from "./views/watch.js";
import * as browse from "./views/browse.js";
import * as account from "./views/account.js";
import * as me from "./views/me.js";
import * as studio from "./views/studio.js";
import * as vertical from "./views/vertical.js";

const routes = [
  { re: /^\/$/, view: home.render, nav: "home", flush: true },
  { re: /^\/kategoriler(?:\/([\w-]+))?$/, keys: ["genre"], view: browse.render, nav: "browse" },
  { re: /^\/yapim\/([\w-]+)$/, keys: ["id"], view: detail.render, nav: "home", flush: true },
  { re: /^\/izle\/([\w-]+)$/, keys: ["id"], view: watch.render, nav: null },
  { re: /^\/dizi\/([\w-]+)$/, keys: ["id"], view: vertical.render, nav: null },
  { re: /^\/ara$/, view: browse.renderSearch, nav: "search" },
  { re: /^\/hesap$/, view: account.render, nav: "me", flush: true },
  { re: /^\/alanim$/, view: me.render, nav: "me" },
  { re: /^\/studyo$/, view: studio.render, nav: "studio" }
];

const main = document.getElementById("app");
let cleanup = null;
let renderId = 0;

async function router() {
  const raw = location.hash.slice(1) || "/";
  const [path, qs] = raw.split("?");
  const query = new URLSearchParams(qs || "");
  const route = routes.find((r) => r.re.test(path));
  if (!route) { location.replace("#/"); return; }
  const m = path.match(route.re);
  const params = {};
  (route.keys || []).forEach((k, i) => (params[k] = m[i + 1]));

  const id = ++renderId;
  try { cleanup?.(); } catch (e) { console.error(e); }
  cleanup = null;

  document.querySelectorAll("[data-nav]").forEach((a) => a.classList.toggle("active", a.dataset.nav === route.nav));
  const root = document.createElement("div");
  main.replaceChildren(root);
  try {
    const c = await route.view(root, params, query);
    if (id !== renderId) { c?.(); return; }
    cleanup = c || null;
  } catch (e) {
    console.error(e);
    root.innerHTML = `<div class="page"><h1 class="page-title">Bir şeyler ters gitti</h1><p class="page-sub">${esc(e.message)}</p><button class="btn btn-glass" onclick="location.reload()">Yeniden yükle</button></div>`;
  }
  if (!sameRouteRerender) window.scrollTo(0, 0);
  sameRouteRerender = false;
  onScroll();
}

let sameRouteRerender = false;

function updateAvatar() {
  const a = document.getElementById("avatarBtn");
  const u = store.user;
  a.textContent = u ? (u.name[0] || "?").toUpperCase() : "";
  a.innerHTML = u ? esc((u.name[0] || "?").toUpperCase()) : '<svg viewBox="0 0 24 24" style="width:20px;height:20px"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>';
  a.setAttribute("aria-label", u ? `Hesap: ${u.name}` : "Giriş yap");
}

const topbar = document.getElementById("topbar");
function onScroll() { topbar.classList.toggle("solid", window.scrollY > 40); }

async function boot() {
  window.addEventListener("scroll", onScroll, { passive: true });
  await Promise.all([store.init(), loadCatalog().catch(() => null)]);
  updateAvatar();
  let lastUid = store.user?.uid;
  store.onChange(() => {
    updateAvatar();
    // Başka cihazdan / sekmeden oturum değişirse görünümü tazele
    if (store.user?.uid !== lastUid) { lastUid = store.user?.uid; if (!location.hash.startsWith("#/izle")) { sameRouteRerender = true; router(); } }
  });
  window.addEventListener("hashchange", router);
  await router();
  document.getElementById("splash").classList.add("hide");
}

boot();
