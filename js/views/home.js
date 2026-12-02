import { loadCatalog, byGenre, recommendations, getTitle, genreName, matchPercent } from "../catalog.js";
import { store } from "../store.js";
import { esc, row, icons, fmtDuration, card, watchHref } from "../ui.js";
import { loadSeries } from "./vertical.js";

export async function render(app) {
  const cat = await loadCatalog();
  const all = cat.titles;
  const featured = all.filter((t) => t.featured).sort((a, b) => b.popularity - a.popularity);
  const pop = [...all].sort((a, b) => b.popularity - a.popularity);
  const cont = store.continueWatching().map((p) => getTitle(p.id)).filter(Boolean);
  const rec = recommendations();
  const day = all[Math.floor(Date.now() / 86400000) % all.length]; // her gün değişen öneri
  const films = all.filter((t) => t.type === "film");
  const series = all.filter((t) => t.type === "series");
  const newest = [...all].sort((a, b) => (b.added || "").localeCompare(a.added || "") || b.year - a.year);
  const vertical = all.filter((t) => t.format === "vertical");
  const aiMade = all.filter((t) => t.ai);
  const yerli = all.filter((t) => t.origin === "yerli");
  const intl = all.filter((t) => t.origin === "uluslararasi");

  const genreRows = cat.genres.map((g) => ({ g, items: byGenre(g.id) })).filter((x) => x.items.length);

  app.innerHTML = `
    <section class="hero" id="hero">
      <div class="hero-bg" id="heroBg"></div>
      <div class="hero-content" id="heroContent"></div>
      ${featured.length > 1 ? `<div class="hero-dots">${featured.map((_, i) => `<button data-i="${i}" aria-label="Öne çıkan ${i + 1}"></button>`).join("")}</div>` : ""}
    </section>
    <div class="rows">
      ${row("İzlemeye Devam Et", cont)}
      ${row(rec.personalized ? "Sana Özel" : "Sana Özel — izledikçe kişiselleşir", rec.list)}
      ${day ? dayPick(day) : ""}
      ${row("Trend", pop, { poster: true })}
      ${row("Popüler Filmler", films.sort((a, b) => b.popularity - a.popularity))}
      ${row("Trend Diziler", series)}
      ${row("Yeni Eklenenler", newest)}
      ${row("Editörün Top 10", pop, { ranked: true })}
      ${vertical.length ? row("Dikey Kısa Diziler", vertical, { poster: true }) : comingRow("Dikey Kısa Diziler", "Telefon için tam ekran, 1-5 dakikalık bölümlü diziler bir sonraki aşamada bu rafta.", "")}
      ${aiMade.length ? row("Yapay Zekâ Filmleri", aiMade) : comingRow("Yapay Zekâ Filmleri", "DREAMFLIX AI Stüdyo ile üretilen ilk yapımlar burada yayınlanacak.", `<a class="btn btn-grad small" href="#/studyo">${icons.spark} Stüdyoya git</a>`)}
      ${genreRows.map(({ g, items }) => row(g.name, items, { more: `#/kategoriler/${g.id}` })).join("")}
      ${row("Yerli Yapımlar", yerli)}
      ${row("Uluslararası Yapımlar", intl)}
    </div>
    <footer class="footer">
      <b>DREAMFLIX AI</b> — Hayal Et. Oluştur. İzle.<br/>
      Test kataloğundaki filmler Blender Foundation'ın Creative Commons lisanslı açık filmleridir; her yapımın lisansı detay sayfasında yer alır.
    </footer>`;

  // Hero döngüsü
  let i = 0, timer;
  const show = (n) => {
    i = (n + featured.length) % featured.length;
    const t = featured[i];
    if (!t) return;
    const bg = app.querySelector("#heroBg");
    bg.style.backgroundImage = `url("${t.backdrop}"), radial-gradient(900px 500px at 70% 30%, ${t.accent || "#8b5cf6"}55, transparent 70%)`;
    bg.style.animation = "none"; bg.offsetHeight; bg.style.animation = "";
    const p = store.getProgress(t.id);
    const resume = p && !p.done && p.t > 5;
    const m = matchPercent(t);
    app.querySelector("#heroContent").innerHTML = `
      <span class="eyebrow"><i></i>${i === 0 ? "Haftanın Öne Çıkanı" : "Öne Çıkan"}</span>
      <h1>${esc(t.title)}</h1>
      ${t.original !== t.title ? `<div class="orig">${esc(t.original)}</div>` : ""}
      <div class="meta">${m ? `<span class="badge match">%${m} eşleşme</span><span class="sep"></span>` : ""}<span>${t.year}</span><span class="sep"></span><span>${fmtDuration(t.duration)}</span><span class="badge">${esc(t.age)}</span><span>${t.genres.slice(0, 3).map(genreName).join(" · ")}</span></div>
      <p class="syn">${esc(t.synopsis)}</p>
      <div class="actions">
        <a class="btn btn-primary" href="${watchHref(t)}">${icons.play} ${resume ? "Devam Et" : "İzle"}</a>
        <a class="btn btn-glass" href="#/yapim/${t.id}">${icons.info} Detaylar</a>
      </div>`;
    app.querySelectorAll(".hero-dots button").forEach((b, j) => b.classList.toggle("on", j === i));
  };
  show(0);
  const start = () => { clearInterval(timer); if (featured.length > 1) timer = setInterval(() => show(i + 1), 9000); };
  start();
  app.querySelector(".hero-dots")?.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) { show(+b.dataset.i); start(); } });

  // DramaBox tarzı "Devam Et" çubuğu: en son yarım kalan dikey dizi
  const lastSeries = all.filter((x) => x.seriesFile && store.getSeriesPos(x.id)).sort((a, b) => store.getSeriesPos(b.id).at - store.getSeriesPos(a.id).at)[0];
  if (lastSeries && sessionStorage.getItem("df_cont_closed") !== lastSeries.id) {
    const sp = store.getSeriesPos(lastSeries.id);
    const total = lastSeries.episodes || (await loadSeries(lastSeries)).episodes.length;
    if (sp.ep <= total) {
      const bar = document.createElement("div");
      bar.className = "cont-bar";
      bar.innerHTML = `<img src="${esc(lastSeries.poster)}" alt="" /><div class="ct"><b>${esc(lastSeries.title)}</b><span>Böl. ${sp.ep} / Böl. ${total}</span></div>
        <a class="btn btn-glass small" href="#/dizi/${lastSeries.id}">Devam Et</a><button class="x" aria-label="Kapat">${icons.close}</button>`;
      bar.querySelector(".x").onclick = () => { try { sessionStorage.setItem("df_cont_closed", lastSeries.id); } catch {} bar.remove(); };
      app.appendChild(bar);
    }
  }

  return () => clearInterval(timer);
}

function dayPick(t) {
  return `<section class="row"><div class="row-head"><h2>Günün Önerisi</h2></div>
    <div style="padding:0 var(--pad)"><div class="grid wide" style="grid-template-columns:minmax(0,1fr)">
      <a href="#/yapim/${t.id}" class="card" style="aspect-ratio:auto;min-height:220px;display:grid">
        <img src="${esc(t.backdrop)}" alt="" loading="lazy" style="position:absolute;inset:0" />
        <div class="cap" style="max-width:560px"><span class="eyebrow" style="margin-bottom:10px"><i></i>Bugün için seçtik</span><b style="font-size:26px;margin-top:10px">${esc(t.title)}</b><span style="color:#ddd;font-size:14px;line-height:1.5;margin-top:6px">${esc(t.synopsis)}</span></div>
      </a></div></div></section>`;
}

function comingRow(title, text, cta) {
  return `<section class="row"><div class="row-head"><h2>${esc(title)}</h2></div>
    <div class="notice"><span class="dot"></span><div style="flex:1">${esc(text)}</div>${cta}</div></section>`;
}

export { card };
