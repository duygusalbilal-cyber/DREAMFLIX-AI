import { loadCatalog, getTitle, recommendations, genreName } from "../catalog.js";
import { store } from "../store.js";
import { Player } from "../player.js";

export async function render(app, { id }, query) {
  await loadCatalog();
  const t = getTitle(id);
  if (!t) { location.replace("#/"); return; }
  if (t.seriesFile) { location.replace(`#/dizi/${t.id}`); return; }
  document.body.classList.add("watching");
  const p = store.getProgress(t.id);
  const startAt = query.get("bas") ? 0 : p && !p.done ? p.t : 0;
  const nextT = recommendations().list.find((x) => x.id !== t.id);

  app.innerHTML = `<div class="watch"></div>`;
  const player = new Player(app.querySelector(".watch"), {
    title: t.title,
    subtitle: `${t.year} · ${t.genres.slice(0, 2).map(genreName).join(" · ")}`,
    sources: t.sources,
    startAt,
    onProgress: (cur, dur) => store.setProgress(t.id, cur, dur),
    onClose: () => (history.length > 1 ? history.back() : (location.hash = `#/yapim/${t.id}`)),
    next: nextT ? { title: nextT.title, go: () => location.replace(`#/izle/${nextT.id}`) } : null
  });
  app.querySelector(".player").focus();

  return () => { player.destroy(); store.flush(); document.body.classList.remove("watching"); };
}
