// Dikey kısa dizi oynatıcı (9:16, kaydırmalı bölüm akışı)
import { loadCatalog, getTitle } from "../catalog.js";
import { store } from "../store.js";
import { ScenePlayer, unlockAudio, initVoices, ttsInfo } from "../scene-player.js";
import { esc, icons, toast, requireLogin, shareTitle, imgTag } from "../ui.js";

const seriesCache = new Map();
export async function loadSeries(t) {
  if (seriesCache.has(t.id)) return seriesCache.get(t.id);
  const r = await fetch(t.seriesFile, { cache: "no-cache" });
  if (!r.ok) throw new Error("Dizi bilgisi yüklenemedi");
  const s = await r.json();
  seriesCache.set(t.id, s);
  return s;
}

let audioUnlocked = false;
const prefs = { muted: false, subs: true };

export async function render(app, { id }, query) {
  await loadCatalog();
  const t = getTitle(id);
  if (!t || !t.seriesFile) { location.replace("#/"); return; }
  const s = await loadSeries(t);
  const eps = s.episodes;
  const pos = store.getSeriesPos(id);
  let cur = Math.min(eps.length - 1, Math.max(0, (+query.get("b") || pos?.ep || 1) - 1));
  const startScene = !query.get("b") && pos && pos.ep - 1 === cur ? pos.scene : 0;
  const epTotals = eps.map((e) => e.scenes.flatMap((sc) => sc.lines).reduce((a, l) => a + Math.max(1.6, l.text.length / 14), 0));
  const grand = epTotals.reduce((a, b) => a + b, 0);

  document.body.classList.add("watching");
  app.innerHTML = `
    <div class="vfeed" tabindex="0">
      ${eps.map((e, i) => `
        <section class="vslide" data-i="${i}">
          <div class="vstage">
            <div class="vplayer"><img class="vposter" src="assets/ai/${esc(s.id)}/e${e.n}-s1.jpg" onerror="this.onerror=null;this.src='assets/art/${esc(s.id)}/${esc(e.scenes[0].loc)}.svg'" alt="" /></div>
            <div class="vui">
              <div class="v-top">
                <button class="v-ic" data-a="back" aria-label="Geri">${icons.back}</button>
                <div class="v-t"><b>${esc(s.title)}</b><span>Bölüm ${e.n} / ${eps.length}</span></div>
                <button class="v-ic" data-a="cc" aria-label="Altyazı">${icons.cc}</button>
                <button class="v-ic" data-a="mute" aria-label="Ses">${icons.vol}</button>
              </div>
              <div class="v-center"><button class="v-play" data-a="toggle" aria-label="Oynat">${icons.play}</button></div>
              <div class="v-rail">
                <button data-a="like" aria-label="Beğen">${icons.heart}<span>Beğen</span></button>
                <button data-a="list" aria-label="Listeme ekle">${icons.plus}<span>Listem</span></button>
                <button data-a="follow" aria-label="Takip et"><svg viewBox="0 0 24 24"><path d="M15 19a6 6 0 0 0-12 0"/><circle cx="9" cy="8" r="4"/><path d="M19 8v6M16 11h6"/></svg><span>Takip</span></button>
                <button data-a="comments" aria-label="Yorumlar"><svg viewBox="0 0 24 24"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/></svg><span>Yorum</span></button>
                <button data-a="share" aria-label="Paylaş">${icons.share}<span>Paylaş</span></button>
                <button data-a="eps" aria-label="Bölümler"><svg viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h10"/></svg><span>Bölümler</span></button>
              </div>
              <div class="v-bottom">
                <div class="v-badges"><span class="badge ai-b">AI Dizi</span><span class="badge">Sentetik Türkçe ses</span></div>
                <h3>${e.n}. Bölüm · ${esc(e.title)}</h3>
                <p>${esc(e.summary)}</p>
                <div class="v-prog"><i></i></div>
              </div>
            </div>
          </div>
        </section>`).join("")}
    </div>
    <div class="v-sheet" hidden></div>
    <div class="v-gate" ${audioUnlocked ? "hidden" : ""}>
      <div class="v-gate-in">
        ${imgTag(t, "poster")}
        <h2>${esc(s.title)}</h2>
        <p>${esc(s.logline)}</p>
        <button class="btn btn-grad" data-a="start">${icons.play} ${cur > 0 || startScene ? `${cur + 1}. bölümden devam et` : "1. bölümü başlat"}</button>
        <small>${esc(s.production)}</small>
      </div>
    </div>
    <div class="v-next" hidden></div>`;

  const feed = app.querySelector(".vfeed");
  const slides = [...app.querySelectorAll(".vslide")];
  const sheet = app.querySelector(".v-sheet");
  const gate = app.querySelector(".v-gate");
  const nextBox = app.querySelector(".v-next");
  let player = null, active = -1, nextTimer = null;

  const refreshButtons = () => {
    slides.forEach((sl) => {
      sl.querySelector('[data-a="like"]').classList.toggle("on", store.has("likes", id));
      sl.querySelector('[data-a="list"]').classList.toggle("on", store.has("myList", id));
      const f = sl.querySelector('[data-a="follow"]');
      f.classList.toggle("on", store.has("following", id));
      f.querySelector("span").textContent = store.has("following", id) ? "Takipte" : "Takip";
      sl.querySelector('[data-a="mute"]').innerHTML = prefs.muted ? icons.mute : icons.vol;
      sl.querySelector('[data-a="cc"]').classList.toggle("off", !prefs.subs);
    });
  };
  refreshButtons();

  const setPlayingUI = (playing) => slides[active]?.classList.toggle("paused", !playing);

  function activate(i, scene = 0, autoplay = audioUnlocked) {
    if (i === active && player) return;
    clearInterval(nextTimer); nextBox.hidden = true;
    player?.destroy();
    slides.forEach((sl, j) => { if (j !== active || j === i) return; sl.querySelector(".vplayer").innerHTML = `<img class="vposter" src="assets/ai/${s.id}/e${eps[j].n}-s1.jpg" onerror="this.onerror=null;this.src='assets/art/${s.id}/${eps[j].scenes[0].loc}.svg'" alt="" />`; });
    active = i;
    const sl = slides[i];
    const bar = sl.querySelector(".v-prog i");
    player = new ScenePlayer(sl.querySelector(".vplayer"), s, i, {
      startScene: scene, muted: prefs.muted, subs: prefs.subs,
      onProgress: (el, tot) => {
        bar.style.width = `${Math.min(100, (el / tot) * 100)}%`;
        const before = epTotals.slice(0, i).reduce((a, b) => a + b, 0);
        if (store.user) store.setProgress(id, before + el, grand);
      },
      onLine: (sc) => store.setSeriesPos(id, eps[i].n, sc),
      onEnded: () => { setPlayingUI(false); store.setSeriesPos(id, Math.min(eps.length, eps[i].n + 1), 0); showNext(i); }
    });
    history.replaceState(null, "", `#/dizi/${id}?b=${eps[i].n}`);
    setPlayingUI(false);
    if (autoplay) { player.play(); setPlayingUI(true); }
  }

  function showNext(i) {
    if (i >= eps.length - 1) {
      nextBox.innerHTML = `<div class="v-next-in"><b>Sezon finali</b><p>${esc(s.title)} birinci sezonunu bitirdin.</p>
        <div class="actions"><button class="btn btn-primary small" data-a="restart">Baştan izle</button><button class="btn btn-glass small" data-a="back">Çık</button></div></div>`;
      nextBox.hidden = false; return;
    }
    let n = 3;
    const e = eps[i + 1];
    const draw = () => (nextBox.innerHTML = `<div class="v-next-in"><small>Sıradaki</small><b>${e.n}. Bölüm · ${esc(e.title)}</b><p>${n} sn içinde başlıyor</p>
      <div class="actions"><button class="btn btn-primary small" data-a="go-next">${icons.play} Şimdi</button><button class="btn btn-ghost small" data-a="stay">İptal</button></div></div>`);
    draw(); nextBox.hidden = false;
    nextTimer = setInterval(() => { n--; if (n <= 0) { clearInterval(nextTimer); goTo(i + 1); } else draw(); }, 1000);
  }

  function goTo(i) {
    nextBox.hidden = true;
    slides[i]?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  // Kaydırınca aktif bölümü bul
  let ready = false;
  const io = new IntersectionObserver((entries) => {
    if (!ready) return;
    entries.forEach((en) => { if (en.isIntersecting && en.intersectionRatio > 0.6) activate(+en.target.dataset.i); });
  }, { root: feed, threshold: [0.6] });
  slides.forEach((sl) => io.observe(sl));

  // İlk konum
  requestAnimationFrame(() => { feed.scrollTop = cur * feed.clientHeight; activate(cur, startScene, false); setTimeout(() => (ready = true), 400); });
  initVoices();

  function openSheet(kind) {
    player?.pause(); setPlayingUI(false);
    const e = eps[active];
    if (kind === "eps") {
      const p = store.getSeriesPos(id);
      sheet.innerHTML = `<div class="v-sheet-in"><div class="v-sheet-h"><b>${esc(s.title)} · Bölümler</b><button data-a="close-sheet" aria-label="Kapat">${icons.close}</button></div>
        <div class="ep-grid">${eps.map((x, j) => `<button class="ep ${j === active ? "cur" : ""} ${p && x.n < p.ep ? "seen" : ""}" data-a="pick-ep" data-i="${j}"><b>${x.n}</b><span>${esc(x.title)}</span></button>`).join("")}</div>
        <div class="v-cast"><b>Oyuncular (AI karakterler)</b>${Object.entries(s.characters).filter(([k]) => k !== "anlatici").map(([, c]) => `<div><i style="background:${c.color}"></i><span><b>${esc(c.name)}</b> ${esc(c.role || "")}</span></div>`).join("")}</div></div>`;
    } else {
      const key = `${id}#${e.n}`;
      const list = store.comments(key);
      sheet.innerHTML = `<div class="v-sheet-in"><div class="v-sheet-h"><b>${e.n}. Bölüm · Yorumlar</b><button data-a="close-sheet" aria-label="Kapat">${icons.close}</button></div>
        <p class="v-note">Yorumlar şimdilik yalnızca senin hesabında görünür. Firebase bağlanınca herkese açık olacak.</p>
        <form class="v-cform"><input class="input" name="c" maxlength="500" placeholder="${store.user ? "Yorumunu yaz…" : "Yorum için giriş yap"}" ${store.user ? "" : "disabled"} /><button class="btn btn-grad small" ${store.user ? "" : "disabled"}>Gönder</button></form>
        <div class="v-clist">${list.length ? list.map((c) => `<div class="v-c"><b>${esc(c.name)}</b><span>${new Date(c.at).toLocaleString("tr-TR", { dateStyle: "short", timeStyle: "short" })}</span><p>${esc(c.text)}</p></div>`).join("") : `<div class="empty">Bu bölüme henüz yorum yok.</div>`}</div>
        ${store.user ? "" : `<a class="btn btn-glass block" href="#/hesap?r=${encodeURIComponent(`/dizi/${id}?b=${e.n}`)}">Giriş yap</a>`}</div>`;
    }
    sheet.hidden = false;
  }

  app.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const inp = ev.target.c;
    if (!inp.value.trim()) return;
    store.addComment(`${id}#${eps[active].n}`, inp.value.trim());
    openSheet("comments");
  });

  app.addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-a]");
    if (!b) {
      if (ev.target.closest(".v-sheet") && !ev.target.closest(".v-sheet-in")) { sheet.hidden = true; }
      else if (ev.target.closest(".vstage") && !ev.target.closest(".v-rail, .v-top, .v-bottom")) { const p = player?.toggle(); setPlayingUI(!!p); }
      return;
    }
    const a = b.dataset.a;
    switch (a) {
      case "start":
        unlockAudio(); audioUnlocked = true; gate.hidden = true;
        initVoices().then(() => { if (!ttsInfo().voice && !prefs.muted) toast("Bu cihazda Türkçe ses bulunamadı; altyazıyla izleniyor"); });
        player?.play(); setPlayingUI(true); break;
      case "toggle": { if (!audioUnlocked) { unlockAudio(); audioUnlocked = true; gate.hidden = true; } const p = player?.toggle(); setPlayingUI(!!p); break; }
      case "back": player?.destroy(); history.length > 1 ? history.back() : (location.hash = `#/yapim/${id}`); break;
      case "mute": prefs.muted = !prefs.muted; player?.setMuted(prefs.muted); refreshButtons(); toast(prefs.muted ? "Ses kapalı · altyazıyla devam" : "Ses açık"); break;
      case "cc": prefs.subs = !prefs.subs; player?.setSubs(prefs.subs); refreshButtons(); toast(prefs.subs ? "Altyazı açık" : "Altyazı kapalı"); break;
      case "like": if (requireLogin("Beğenmek için giriş yap.")) { store.toggle("likes", id); refreshButtons(); } break;
      case "list": if (requireLogin("Listene eklemek için giriş yap.")) { toast(store.toggle("myList", id) ? "Listene eklendi" : "Listenden çıkarıldı"); refreshButtons(); } break;
      case "follow": if (requireLogin("Takip etmek için giriş yap.")) { toast(store.toggle("following", id) ? "Dizi takip ediliyor" : "Takipten çıkıldı"); refreshButtons(); } break;
      case "share": shareTitle(t); break;
      case "comments": openSheet("comments"); break;
      case "eps": openSheet("eps"); break;
      case "close-sheet": sheet.hidden = true; break;
      case "pick-ep": sheet.hidden = true; goTo(+b.dataset.i); break;
      case "go-next": clearInterval(nextTimer); goTo(active + 1); break;
      case "stay": clearInterval(nextTimer); nextBox.hidden = true; break;
      case "restart": nextBox.hidden = true; goTo(0); setTimeout(() => { if (active === 0) { player?.seekScene(0); player?.play(); setPlayingUI(true); } }, 600); break;
    }
  });

  const onKey = (e) => {
    if (e.target.matches("input, textarea")) return;
    if (e.key === "ArrowDown") { e.preventDefault(); goTo(Math.min(eps.length - 1, active + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); goTo(Math.max(0, active - 1)); }
    else if (e.key === " ") { e.preventDefault(); if (!audioUnlocked) { unlockAudio(); audioUnlocked = true; gate.hidden = true; } setPlayingUI(!!player?.toggle()); }
    else if (e.key === "Escape") { sheet.hidden = true; }
  };
  document.addEventListener("keydown", onKey);
  const onHide = () => { if (document.hidden) { player?.pause(); setPlayingUI(false); } };
  document.addEventListener("visibilitychange", onHide);

  return () => {
    io.disconnect(); clearInterval(nextTimer); player?.destroy(); store.flush();
    document.removeEventListener("keydown", onKey);
    document.removeEventListener("visibilitychange", onHide);
    document.body.classList.remove("watching");
  };
}
