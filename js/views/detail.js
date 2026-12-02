import { loadCatalog, getTitle, genreName, matchPercent } from "../catalog.js";
import { store } from "../store.js";
import { esc, icons, fmtDuration, fmtTime, row, toast, requireLogin, shareTitle, watchHref, bgImage } from "../ui.js";
import { loadSeries } from "./vertical.js";
import { loadAiIndex, sceneImage } from "../scene-player.js";

export async function render(app, { id }) {
  const cat = await loadCatalog();
  const t = getTitle(id);
  if (!t) { app.innerHTML = `<div class="page"><h1 class="page-title">Yapım bulunamadı</h1><p class="page-sub">Aradığın yapım kaldırılmış veya bağlantı hatalı olabilir.</p><a class="btn btn-glass" href="#/">Ana sayfaya dön</a></div>`; return; }

  const similar = cat.titles
    .filter((x) => x.id !== t.id)
    .map((x) => ({ x, s: x.genres.filter((g) => t.genres.includes(g)).length }))
    .sort((a, b) => b.s - a.s || b.x.popularity - a.x.popularity)
    .map((a) => a.x);

  const series = t.seriesFile ? await loadSeries(t).catch(() => null) : null;
  const aiIdx = series ? await loadAiIndex(t.id) : null;
  const draw = () => {
    const sp = series ? store.getSeriesPos(t.id) : null;
    const p = store.getProgress(t.id);
    const resume = p && !p.done && p.t > 5;
    const inList = store.has("myList", t.id);
    const fav = store.has("favorites", t.id);
    const m = matchPercent(t);
    app.innerHTML = `
      <section class="detail-hero">
        <div class="hero-bg" style='background-image:${esc(bgImage(t))}'></div>
        <div class="hero-content">
          <span class="eyebrow"><i></i>${t.type === "series" ? "Dizi" : "Film"}${t.ai ? " · AI Yapım" : ""}</span>
          <h1>${esc(t.title)}</h1>
          ${t.original !== t.title ? `<div class="orig">${esc(t.original)}</div>` : ""}
          <div class="meta">${m ? `<span class="badge match">%${m} eşleşme</span><span class="sep"></span>` : ""}<span>${t.year}</span><span class="sep"></span><span>${fmtDuration(t.duration)}</span><span class="badge">${esc(t.age)}</span><span class="badge">${series ? `${series.episodes.length} bölüm · Dikey 9:16` : t.sources.some((s) => s.type === "hls") ? "Uyarlanabilir akış" : "MP4"}</span></div>
          ${resume ? `<div style="margin:16px 0 0;max-width:360px"><div style="height:4px;border-radius:4px;background:rgba(255,255,255,.2)"><div style="height:100%;width:${((p.t / p.d) * 100).toFixed(1)}%;background:var(--red);border-radius:4px"></div></div><div style="font-size:13px;color:var(--muted);margin-top:6px">${fmtTime(p.d - p.t)} kaldı</div></div>` : ""}
          <div class="actions" style="margin-top:22px">
            <a class="btn btn-primary" href="${watchHref(t)}">${icons.play} ${series ? (sp ? `${sp.ep}. bölümden devam et` : "1. bölümü izle") : resume ? "Devam Et" : "İzle"}</a>
            ${series && sp ? `<a class="btn btn-glass" href="#/dizi/${t.id}?b=1">Baştan başla</a>` : !series && resume ? `<a class="btn btn-glass" href="#/izle/${t.id}?bas=1">Baştan başla</a>` : ""}
            <button class="round-btn ${inList ? "on" : ""}" data-act="list" aria-label="Listeme ekle" title="Listeme ekle">${inList ? icons.check : icons.plus}</button>
            <button class="round-btn ${fav ? "on" : ""}" data-act="fav" aria-label="Favorilere ekle" title="Favorilere ekle">${icons.heart}</button>
            <button class="round-btn" data-act="share" aria-label="Paylaş" title="Paylaş">${icons.share}</button>
          </div>
        </div>
      </section>
      <div class="detail-body">
        <div>
          <p>${esc(t.synopsis)}</p>
          ${series ? `<h2 style="font-size:20px;margin:26px 0 12px">Bölümler</h2><div class="list">${series.episodes.map((e) => `<a class="list-item" style="grid-template-columns:70px 1fr" href="#/dizi/${t.id}?b=${e.n}"><img src="${sceneImage(series, e.n, 0, aiIdx)}" alt="" style="width:70px;aspect-ratio:9/16;object-fit:cover" loading="lazy" /><div><b>${e.n}. ${esc(e.title)}${sp && e.n < sp.ep ? ' <span style="color:#4ade80">✓</span>' : ""}</b><span>${esc(e.summary)}</span></div></a>`).join("")}</div>
          <h2 style="font-size:20px;margin:26px 0 12px">AI Oyuncular</h2><div class="facts">${Object.entries(series.characters).filter(([k]) => k !== "anlatici").map(([, c]) => `<div><b style="color:${c.color}">${esc(c.name)}</b>${esc(c.role || "")}</div>`).join("")}</div>` : ""}
        </div>
        <div class="facts">
          <div><b>Türler</b>${t.genres.map((g) => `<a href="#/kategoriler/${g}">${esc(genreName(g))}</a>`).join(", ")}</div>
          <div><b>Orijinal ad</b>${esc(t.original)}</div>
          <div><b>Yapım</b>${esc(t.credit || "—")}</div>
          ${series ? `<div><b>Nasıl üretildi</b>Senaryo ve diyaloglar yapay zekâ ile yazıldı. Sahneler AI çizimleri ve kamera hareketleriyle canlandırılır; sesler cihazının Türkçe sentetik sesidir. Üretilen AI video klipler eklendikçe sahnelerin yerini alır.</div>` : ""}
          ${t.license ? `<div><b>Lisans</b><a href="${esc(t.license.url)}" target="_blank" rel="noopener">${esc(t.license.name)}</a></div>` : ""}
          <div><b>Yaş sınırı</b>${esc(t.age)}</div>
        </div>
      </div>
      ${row("Benzer Yapımlar", similar)}
      <div style="height:30px"></div>`;
  };
  draw();

  app.addEventListener("click", (e) => {
    const b = e.target.closest("[data-act]");
    if (!b) return;
    const a = b.dataset.act;
    if (a === "share") return shareTitle(t);
    if (!requireLogin("Listeni kaydetmek için giriş yap.")) return;
    if (a === "list") toast(store.toggle("myList", t.id) ? "Listene eklendi" : "Listenden çıkarıldı");
    if (a === "fav") toast(store.toggle("favorites", t.id) ? "Favorilere eklendi" : "Favorilerden çıkarıldı");
    draw();
  });
}
