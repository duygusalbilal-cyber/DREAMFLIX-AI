import { loadCatalog, byGenre, search } from "../catalog.js";
import { esc, card } from "../ui.js";

export async function render(app, { genre }) {
  const cat = await loadCatalog();
  let type = "all", origin = "all";

  const draw = () => {
    let items = genre ? byGenre(genre) : [...cat.titles].sort((a, b) => b.popularity - a.popularity);
    if (type !== "all") items = items.filter((t) => t.type === type);
    if (origin !== "all") items = items.filter((t) => t.origin === origin);
    const gName = genre ? cat.genreName[genre] : null;
    app.innerHTML = `<div class="page">
      <h1 class="page-title">${esc(gName || "Kategoriler")}</h1>
      <p class="page-sub">${gName ? `${items.length} yapım` : "Türlere göz at, filtrele, keşfet."}</p>
      <div class="chips" style="margin-bottom:12px">
        <a class="chip ${!genre ? "on" : ""}" href="#/kategoriler">Tümü <small>${cat.titles.length}</small></a>
        ${cat.genres.map((g) => { const n = byGenre(g.id).length; return `<a class="chip ${genre === g.id ? "on" : ""}" href="#/kategoriler/${g.id}">${esc(g.name)} <small>${n}</small></a>`; }).join("")}
      </div>
      <div class="chips" style="margin-bottom:24px">
        ${[["all", "Hepsi"], ["film", "Filmler"], ["series", "Diziler"]].map(([v, l]) => `<button class="chip ${type === v ? "on" : ""}" data-type="${v}">${l}</button>`).join("")}
        <span style="width:10px"></span>
        ${[["all", "Tüm yapımlar"], ["yerli", "Yerli"], ["uluslararasi", "Uluslararası"]].map(([v, l]) => `<button class="chip ${origin === v ? "on" : ""}" data-origin="${v}">${l}</button>`).join("")}
      </div>
      ${items.length ? `<div class="grid">${items.map((t) => card(t, { poster: true })).join("")}</div>`
        : `<div class="empty">Bu seçimde henüz yapım yok. Katalog büyüdükçe burası dolacak.</div>`}
    </div>`;
  };
  draw();
  app.addEventListener("click", (e) => {
    const b = e.target.closest("[data-type],[data-origin]");
    if (!b) return;
    if (b.dataset.type) type = b.dataset.type;
    if (b.dataset.origin) origin = b.dataset.origin;
    draw();
  });
}

export async function renderSearch(app, _p, query) {
  await loadCatalog();
  const q0 = query.get("q") || "";
  app.innerHTML = `<div class="page">
    <h1 class="page-title">Ara</h1>
    <div class="search-box"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
      <input class="input" type="search" placeholder="Film, dizi veya tür ara…" value="${esc(q0)}" autocomplete="off" enterkeyhint="search" aria-label="Ara" /></div>
    <div id="results"></div></div>`;
  const input = app.querySelector("input");
  const out = app.querySelector("#results");
  const run = () => {
    const q = input.value.trim();
    history.replaceState(null, "", `#/ara${q ? `?q=${encodeURIComponent(q)}` : ""}`);
    if (!q) { out.innerHTML = `<p class="page-sub">Yapım adı, orijinal ad, tür veya konu yazabilirsin.</p>`; return; }
    const r = search(q);
    out.innerHTML = r.length ? `<p class="page-sub">${r.length} sonuç</p><div class="grid">${r.map((t) => card(t, { poster: true })).join("")}</div>`
      : `<div class="empty">“${esc(q)}” için sonuç bulunamadı.</div>`;
  };
  input.addEventListener("input", run);
  run();
  setTimeout(() => input.focus(), 50);
}
