// DREAMFLIX "AI Dizi" sahne motoru
// Her sahne: mekân görseli (veya üretilmiş AI klip) + kamera hareketi + efekt
// + Türkçe sentetik ses (tarayıcının kendi TTS'i, ücretsiz) + altyazı.
// Bir sahne için media/clips/<dizi>/e<bölüm>-s<sahne>.mp4 varsa çizim yerine o klip oynar.

const aiIndexCache = new Map();
export async function loadAiIndex(seriesId) {
  if (aiIndexCache.has(seriesId)) return aiIndexCache.get(seriesId);
  let set = new Set();
  try { const r = await fetch(`assets/ai/${seriesId}/index.json`, { cache: "no-cache" }); if (r.ok) set = new Set(await r.json()); } catch {}
  aiIndexCache.set(seriesId, set);
  return set;
}
// Sahne görseli: kendi AI görseli > aynı mekânın başka AI görseli > bölümün bir AI görseli > çizim
export function sceneImage(series, epN, sceneIdx, idx) {
  const base = `assets/ai/${series.id}/`;
  const ep = series.episodes.find((e) => e.n === epN);
  const loc = ep.scenes[sceneIdx].loc;
  if (idx && idx.size) {
    const own = `e${epN}-s${sceneIdx + 1}.jpg`;
    if (idx.has(own)) return base + own;
    for (const e of series.episodes) for (let j = 0; j < e.scenes.length; j++) {
      const f = `e${e.n}-s${j + 1}.jpg`;
      if (e.scenes[j].loc === loc && idx.has(f)) return base + f;
    }
    for (let j = 0; j < ep.scenes.length; j++) if (idx.has(`e${epN}-s${j + 1}.jpg`)) return base + `e${epN}-s${j + 1}.jpg`;
  }
  return `assets/art/${series.id}/${loc}.svg`;
}

const voiceIndexCache = new Map();
export async function loadVoiceIndex(seriesId) {
  if (voiceIndexCache.has(seriesId)) return voiceIndexCache.get(seriesId);
  let set = new Set();
  try { const r = await fetch(`assets/voice-gemini/${seriesId}/index.json`, { cache: "no-cache" }); if (r.ok) set = new Set(await r.json()); } catch {}
  voiceIndexCache.set(seriesId, set);
  return set;
}

const clipCache = new Map();
async function findClip(seriesId, ep, sc) {
  const url = `media/clips/${seriesId}/e${ep}-s${sc}.mp4`;
  if (clipCache.has(url)) return clipCache.get(url);
  let ok = false;
  try { const r = await fetch(url, { method: "HEAD", cache: "no-cache" }); ok = r.ok && (r.headers.get("content-type") || "").includes("video"); } catch {}
  clipCache.set(url, ok ? url : null);
  return ok ? url : null;
}

/* ---------- Türkçe ses ---------- */
const tts = {
  voice: null, ready: false, supported: "speechSynthesis" in window,
  _p: null,
  init() {
    if (!this.supported) return Promise.resolve(null);
    if (this._p) return this._p;
    this._p = new Promise((res) => {
      let done = false;
      const pick = () => {
        const vs = speechSynthesis.getVoices();
        const tr = vs.filter((v) => v.lang && v.lang.toLowerCase().replace("_", "-").startsWith("tr"));
        this.voice = tr.find((v) => /yelda|premium|enhanced|neural|natural/i.test(v.name)) || tr[0] || null;
        return vs.length > 0;
      };
      const finish = () => { if (done) return; done = true; pick(); this.ready = true; res(this.voice); };
      if (pick()) return finish();
      speechSynthesis.addEventListener?.("voiceschanged", finish, { once: true });
      setTimeout(finish, 1500);
    });
    return this._p;
  },
  // iOS: ses, kullanıcı dokunuşu içinde bir kez "açılmalı"
  unlock() { if (!this.supported) return; try { const u = new SpeechSynthesisUtterance(" "); u.volume = 0; speechSynthesis.speak(u); } catch {} },
  cancel() { if (this.supported) speechSynthesis.cancel(); }
};
/* ---------- Önceden üretilmiş AI seslendirme (mp3) ---------- */
const SILENT = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";
const voiceAudio = typeof Audio !== "undefined" ? new Audio() : null;
if (voiceAudio) { voiceAudio.preload = "auto"; voiceAudio.setAttribute("playsinline", ""); }
let voiceFails = 0;
const unlockVoiceAudio = () => { if (!voiceAudio) return; try { voiceAudio.src = SILENT; voiceAudio.play().catch(() => {}); } catch {} };

export const ttsInfo = () => ({ supported: tts.supported, voice: tts.voice?.name || null });

const estimate = (text) => Math.max(1.6, text.length / 14);

export class ScenePlayer {
  constructor(root, series, epIndex, { aiIdx = null, voiceIdx = null, startScene = 0, muted = false, subs = true, onProgress, onEnded, onLine } = {}) {
    this.root = root; this.s = series; this.ep = series.episodes[epIndex]; this.epIndex = epIndex;
    this.opts = { onProgress, onEnded, onLine };
    this.aiIdx = aiIdx;
    this.voiceIdx = voiceIdx;
    this.muted = muted; this.subs = subs;
    this.sc = Math.min(startScene, this.ep.scenes.length - 1); this.li = 0;
    this.playing = false; this.token = 0;
    // süre tahmini (ilerleme çubuğu için)
    this.lineDur = this.ep.scenes.map((sc) => sc.lines.map((l) => estimate(l.text)));
    this.total = this.lineDur.flat().reduce((a, b) => a + b, 0);
    this.build();
    this.showScene(this.sc, false);
  }

  build() {
    this.root.innerHTML = `
      <div class="sp">
        <div class="sp-media"></div>
        <div class="sp-fx"></div>
        <div class="sp-sub"><span class="who"></span><span class="txt"></span></div>
      </div>`;
    this.media = this.root.querySelector(".sp-media");
    this.fx = this.root.querySelector(".sp-fx");
    this.subEl = this.root.querySelector(".sp-sub");
  }

  elapsed() {
    let t = 0;
    for (let i = 0; i < this.sc; i++) t += this.lineDur[i].reduce((a, b) => a + b, 0);
    for (let j = 0; j < this.li; j++) t += this.lineDur[this.sc][j] || 0;
    return t;
  }

  async showScene(i, animate = true) {
    const sc = this.ep.scenes[i];
    const art = `assets/art/${this.s.id}/${sc.loc}.svg`;
    const ai = sceneImage(this.s, this.ep.n, i, this.aiIdx);
    const layer = document.createElement("div");
    layer.className = `sp-layer cam-${sc.cam || "static"}`;
    const img = new Image();
    img.alt = ""; img.draggable = false;
    img.onerror = () => { img.onerror = null; img.src = art; };
    img.src = ai;
    layer.appendChild(img);
    // sonraki sahnenin görselini önceden yükle
    if (this.ep.scenes[i + 1]) { const pre = new Image(); pre.src = sceneImage(this.s, this.ep.n, i + 1, this.aiIdx); }
    if (animate) layer.style.opacity = "0";
    this.media.appendChild(layer);
    requestAnimationFrame(() => { layer.style.opacity = "1"; });
    [...this.media.children].slice(0, -1).forEach((el) => setTimeout(() => el.remove(), 700));
    this.fx.className = `sp-fx ${(sc.fx || []).map((f) => "fx-" + f).join(" ")} mood-${sc.mood || "dram"}`;
    // varsa üretilmiş AI klibi kullan
    const clip = await findClip(this.s.id, this.ep.n, i + 1);
    if (clip && layer.isConnected) {
      const v = document.createElement("video");
      Object.assign(v, { src: clip, muted: true, loop: true, playsInline: true, autoplay: true });
      v.setAttribute("playsinline", "");
      v.className = "sp-clip";
      layer.appendChild(v);
      if (this.playing) v.play().catch(() => {});
    }
    // sahne ilk kez açılırken eski kamera animasyonunu oynatılmıyorsa durdur
    layer.style.animationPlayState = this.playing ? "running" : "paused";
  }

  setSub(line) {
    if (!line || !this.subs) { this.subEl.classList.remove("on"); return; }
    const c = this.s.characters[line.who] || { name: "", color: "#fff" };
    const who = this.subEl.querySelector(".who");
    who.textContent = line.who === "anlatici" ? "" : c.name;
    who.style.color = c.color;
    this.subEl.querySelector(".txt").textContent = line.text;
    this.subEl.classList.toggle("narr", line.who === "anlatici");
    this.subEl.classList.add("on");
  }

  speak(line, token) {
    return new Promise((resolve) => {
      const dur = estimate(line.text) * 1000;
      let done = false;
      const finish = () => { if (done) return; done = true; clearTimeout(safety); resolve(); };
      let safety = setTimeout(finish, this.muted ? dur : dur * 2 + 4000);
      if (this.muted) return;
      const ttsFallback = () => {
        if (done || token !== this.token) return finish();
        if (!tts.supported) { clearTimeout(safety); safety = setTimeout(finish, dur); return; }
        const c = this.s.characters[line.who] || {};
        const u = new SpeechSynthesisUtterance(line.text);
        u.lang = "tr-TR";
        if (tts.voice) u.voice = tts.voice;
        u.pitch = c.voice?.pitch ?? 1;
        u.rate = c.voice?.rate ?? 1;
        u.onend = () => setTimeout(finish, 220);
        u.onerror = () => setTimeout(finish, dur);
        speechSynthesis.speak(u);
      };
      // 1) önceden üretilmiş doğal AI sesi
      if (voiceAudio && voiceFails < 3) {
        const fname = `e${this.ep.n}-s${this.sc + 1}-l${this.li + 1}.mp3`;
        // Gemini sesi yalnızca bölümün tüm replikleri hazırsa kullanılır (karakter sesi bölüm içinde değişmesin)
        if (this.geminiEp === undefined) this.geminiEp = !!this.voiceIdx?.size && this.ep.scenes.every((sc, si) => sc.lines.every((_, li) => this.voiceIdx.has(`e${this.ep.n}-s${si + 1}-l${li + 1}.mp3`)));
        const url = this.geminiEp ? `assets/voice-gemini/${this.s.id}/${fname}` : `assets/voice/${this.s.id}/${fname}`;
        const a = voiceAudio;
        a.onended = () => { voiceFails = 0; setTimeout(finish, 250); };
        a.onerror = () => { voiceFails++; a.onerror = null; ttsFallback(); };
        a.onloadedmetadata = () => { if (isFinite(a.duration)) { clearTimeout(safety); safety = setTimeout(finish, a.duration * 1000 + 3000); } };
        a.src = url;
        const p = a.play();
        if (p && p.catch) p.catch((err) => { if (err?.name === "NotAllowedError") { ttsFallback(); } });
        return;
      }
      ttsFallback();
    });
  }

  async loop() {
    const token = ++this.token;
    while (this.playing && token === this.token) {
      const scene = this.ep.scenes[this.sc];
      if (!scene) { this.playing = false; this.setSub(null); this.opts.onEnded?.(); return; }
      const line = scene.lines[this.li];
      if (!line) {
        this.sc++; this.li = 0;
        if (this.sc < this.ep.scenes.length) await this.showScene(this.sc);
        continue;
      }
      this.setSub(line);
      this.opts.onLine?.(this.sc, this.li);
      this.opts.onProgress?.(this.elapsed(), this.total);
      await this.speak(line, token);
      if (token !== this.token || !this.playing) return;
      this.li++;
      this.opts.onProgress?.(this.elapsed(), this.total);
    }
  }

  async play() {
    if (this.playing) return;
    await tts.init();
    this.playing = true;
    this.root.querySelectorAll(".sp-layer").forEach((l) => (l.style.animationPlayState = "running"));
    this.root.querySelectorAll("video").forEach((v) => v.play().catch(() => {}));
    this.loop();
  }
  pause() {
    this.playing = false; this.token++; tts.cancel(); if (voiceAudio) { voiceAudio.onended = voiceAudio.onerror = null; voiceAudio.pause(); }
    this.root.querySelectorAll(".sp-layer").forEach((l) => (l.style.animationPlayState = "paused"));
    this.root.querySelectorAll("video").forEach((v) => v.pause());
  }
  toggle() { this.playing ? this.pause() : this.play(); return this.playing; }
  setMuted(m) { this.muted = m; if (m) { tts.cancel(); voiceAudio?.pause(); } if (this.playing) { this.pause(); this.play(); } }
  setSubs(on) { this.subs = on; if (!on) this.subEl.classList.remove("on"); }
  seekScene(i) {
    const was = this.playing; this.pause();
    this.sc = Math.max(0, Math.min(i, this.ep.scenes.length - 1)); this.li = 0;
    this.showScene(this.sc);
    this.opts.onProgress?.(this.elapsed(), this.total);
    if (was) this.play();
  }
  destroy() { this.pause(); this.root.innerHTML = ""; }
}

export const unlockAudio = () => { unlockVoiceAudio(); tts.unlock(); };
export const initVoices = () => tts.init();
