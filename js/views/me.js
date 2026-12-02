import { loadCatalog, getTitle, recommendations } from "../catalog.js";
import { store } from "../store.js";
import { esc, card, fmtTime, toast } from "../ui.js";

export async function render(app) {
  await loadCatalog();
  if (!store.user) {
    app.innerHTML = `<div class="page"><h1 class="page-title">Alanım</h1>
      <p class="page-sub">İzlemeye devam et, listelerin, geçmişin ve oluşturduğun yapımlar burada toplanır.</p>
      <a class="btn btn-grad" href="#/hesap?r=%2Falanim">Giriş yap veya hesap oluştur</a></div>`;
    return;
  }
  const draw = () => {
    const u = store.user;
    const grid = (ids, empty) => {
      const ts = ids.map(getTitle).filter(Boolean);
      return ts.length ? `<div class="grid">${ts.map((t) => card(t, { poster: true })).join("")}</div>` : `<div class="empty">${empty}</div>`;
    };
    const cont = store.continueWatching();
    const hist = store.history().slice(0, 30);
    const projects = store.projects();
    const drafts = projects.filter((p) => p.status === "taslak");
    const done = projects.filter((p) => p.status === "tamamlandi");
    const pub = projects.filter((p) => p.status === "yayinda");
    app.innerHTML = `<div class="page">
      <div class="me-head"><div class="me-avatar">${esc(u.name[0]?.toUpperCase() || "?")}</div>
        <div><h1>${esc(u.name)}</h1><p>${store.mode === "firebase" ? "Bulut senkron açık" : "Yerel mod — bu cihaz"}</p></div>
        <a class="btn btn-glass small" href="#/hesap" style="margin-left:auto">Hesap</a></div>

      <section class="section"><h2>İzlemeye devam et</h2>${grid(cont.map((c) => c.id), "Yarım bıraktığın bir yapım yok.")}</section>
      <section class="section"><h2>Favorilerim</h2>${grid(store.data.favorites, "Detay sayfasındaki ♥ ile favori ekleyebilirsin.")}</section>
      <section class="section"><h2>Listem / Kaydettiklerim</h2>${grid(store.data.myList, "Detay sayfasındaki + ile listene yapım ekleyebilirsin.")}</section>
      <section class="section"><h2>Takip ettiğim diziler</h2><div class="empty">Dizi takibi, bölümlü dizilerle birlikte bir sonraki aşamada açılıyor.</div></section>
      <section class="section"><h2>Bana önerilenler</h2>${grid(recommendations().list.slice(0, 8).map((t) => t.id), "")}</section>

      <section class="section"><h2>Taslak projelerim</h2>${projList(drafts, "Henüz taslağın yok. AI Stüdyo'da hikâyeni yazıp taslak olarak kaydedebilirsin.")}</section>
      <section class="section"><h2>Tamamlanmış projelerim</h2>${projList(done, "Tamamlanmış yapım yok.")}</section>
      <section class="section"><h2>Yayınladığım yapımlar</h2>${projList(pub, "Yayınlanmış yapım yok.")}</section>

      <section class="section"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px"><h2 style="margin:0">İzleme geçmişi</h2>${hist.length ? `<button class="btn btn-ghost small" data-act="clear">Geçmişi temizle</button>` : ""}</div>
        ${hist.length ? `<div class="list">${hist.map((h) => { const t = getTitle(h.id); if (!t) return ""; const p = store.getProgress(h.id); return `<a class="list-item" href="#/yapim/${t.id}"><img src="${esc(t.backdrop)}" alt="" loading="lazy" /><div><b>${esc(t.title)}</b><span>${new Date(h.at).toLocaleString("tr-TR", { dateStyle: "medium", timeStyle: "short" })}${p ? ` · ${p.done ? "Tamamlandı" : fmtTime(p.t) + " / " + fmtTime(p.d)}` : ""}</span></div></a>`; }).join("")}</div>` : `<div class="empty">İzleme geçmişin boş.</div>`}
      </section></div>`;
  };
  draw();
  app.addEventListener("click", (e) => {
    const a = e.target.closest("[data-act]")?.dataset;
    if (!a) return;
    if (a.act === "clear" && confirm("İzleme geçmişi ve kaldığın yerler silinsin mi?")) { store.clearHistory(); toast("Geçmiş temizlendi"); draw(); }
    if (a.act === "del-proj" && confirm("Bu taslak silinsin mi?")) { store.deleteProject(a.id); draw(); }
  });
}

function projList(list, empty) {
  if (!list.length) return `<div class="empty">${empty}</div>`;
  return `<div class="list">${list.map((p) => `<div class="list-item" style="grid-template-columns:1fr auto">
    <a href="#/studyo?p=${esc(p.id)}"><b>${esc(p.title || "Adsız proje")}</b><span>${esc(p.kind || "")} · ${new Date(p.updated).toLocaleDateString("tr-TR")}</span></a>
    <button class="btn btn-ghost small" data-act="del-proj" data-id="${esc(p.id)}">Sil</button></div>`).join("")}</div>`;
}
