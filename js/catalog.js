// Katalog katmanı: şimdilik data/catalog.json; ileride Firestore "titles"
// koleksiyonu aynı şemayla bu modülün arkasına bağlanır.
import { store } from "./store.js";

let cache = null;

export async function loadCatalog() {
  if (cache) return cache;
  const res = await fetch("data/catalog.json", { cache: "no-cache" });
  if (!res.ok) throw new Error("Katalog yüklenemedi");
  const json = await res.json();
  const byId = new Map(json.titles.map((t) => [t.id, t]));
  const genreName = Object.fromEntries(json.genres.map((g) => [g.id, g.name]));
  cache = { ...json, byId, genreName };
  return cache;
}

export const getTitle = (id) => cache?.byId.get(id) || null;
export const genreName = (id) => cache?.genreName[id] || id;

export function byGenre(id) {
  return cache.titles.filter((t) => t.genres.includes(id)).sort((a, b) => b.popularity - a.popularity);
}

export function search(q) {
  const n = norm(q);
  if (!n) return [];
  return cache.titles
    .map((t) => {
      const hay = norm([t.title, t.original, t.synopsis, ...t.genres.map(genreName)].join(" "));
      const score = (norm(t.title).startsWith(n) ? 3 : 0) + (norm(t.title).includes(n) ? 2 : 0) + (hay.includes(n) ? 1 : 0);
      return { t, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || b.t.popularity - a.t.popularity)
    .map((x) => x.t);
}

const norm = (s) => (s || "").toLocaleLowerCase("tr").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ı/g, "i").trim();

// Basit kişiselleştirme: izlenen/favori/listelenen yapımların türlerinden
// ağırlıklı skor. (Aşama 2'de izleme süresi, bölüm uzunluğu tercihi eklenecek.)
export function recommendations() {
  const d = store.data;
  const weights = {};
  const add = (id, w) => { const t = getTitle(id); if (t) t.genres.forEach((g) => (weights[g] = (weights[g] || 0) + w)); };
  Object.entries(d.progress).forEach(([id, p]) => add(id, 1 + Math.min(p.t / 300, 3) + (p.done ? 2 : 0)));
  d.favorites.forEach((id) => add(id, 3));
  d.myList.forEach((id) => add(id, 1.5));
  const hasSignal = Object.keys(weights).length > 0;
  const seen = new Set(Object.entries(d.progress).filter(([, p]) => p.done).map(([id]) => id));
  const scored = cache.titles
    .filter((t) => !seen.has(t.id))
    .map((t) => ({ t, s: t.genres.reduce((a, g) => a + (weights[g] || 0), 0) + t.popularity / 100 }))
    .sort((a, b) => b.s - a.s)
    .map((x) => x.t);
  return { list: scored, personalized: hasSignal };
}

export function matchPercent(t) {
  const d = store.data;
  const gs = new Set();
  [...Object.keys(d.progress), ...d.favorites, ...d.myList].forEach((id) => getTitle(id)?.genres.forEach((g) => gs.add(g)));
  if (!gs.size) return null;
  const hit = t.genres.filter((g) => gs.has(g)).length / t.genres.length;
  return Math.round(70 + hit * 28);
}
