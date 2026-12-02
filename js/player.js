// DREAMFLIX özel video oynatıcı
// - HLS: hls.js (Chrome/Android/masaüstü) veya yerel HLS (iPhone Safari)
// - MP4 yedek kaynak
// - Kalite / ses dili / altyazı seçenekleri yalnızca kaynakta GERÇEKTEN varsa listelenir.
import { icons, fmtTime, esc } from "./ui.js";

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];
const qualityLabel = (h) => (h >= 4320 ? "8K" : h >= 2160 ? "4K" : `${h}p`);

export class Player {
  constructor(root, { title, subtitle, sources, startAt = 0, onProgress, onEnded, onClose, next }) {
    this.root = root;
    this.opts = { title, subtitle, sources, startAt, onProgress, onEnded, onClose, next };
    this.srcIndex = -1;
    this.hls = null;
    this.mode = null; // "hlsjs" | "native-hls" | "mp4"
    this.lastSave = 0;
    this.build();
    this.bind();
    this.loadNext();
  }

  build() {
    const { title, subtitle } = this.opts;
    this.root.innerHTML = `
      <div class="player loading" tabindex="0">
        <video playsinline webkit-playsinline preload="auto" crossorigin="anonymous"></video>
        <div class="p-spinner"></div>
        <div class="layer">
          <div class="p-top">
            <button class="pbtn" data-a="close" aria-label="Geri">${icons.back}</button>
            <div class="t"><b>${esc(title)}</b><span>${esc(subtitle || "")}</span></div>
          </div>
          <div class="p-center">
            <button data-a="rew" aria-label="10 saniye geri">${icons.rew}</button>
            <button class="big" data-a="toggle" aria-label="Oynat / Duraklat">${icons.play}</button>
            <button data-a="fwd" aria-label="10 saniye ileri">${icons.fwd}</button>
          </div>
          <div class="p-bottom">
            <div class="p-seek" role="slider" aria-label="Zaman çizelgesi" tabindex="0">
              <div class="track"><div class="buf"></div><div class="fill"></div><div class="knob"></div></div>
              <div class="tip">0:00</div>
            </div>
            <div class="p-row">
              <button class="pbtn fillicon" data-a="toggle" aria-label="Oynat / Duraklat">${icons.play}</button>
              <button class="pbtn hide-m" data-a="rew" aria-label="10 sn geri">${icons.rew}</button>
              <button class="pbtn hide-m" data-a="fwd" aria-label="10 sn ileri">${icons.fwd}</button>
              <div class="vol"><button class="pbtn" data-a="mute" aria-label="Sesi aç / kapat">${icons.vol}</button><input type="range" min="0" max="1" step="0.05" value="1" aria-label="Ses düzeyi" /></div>
              <span class="time"><span class="cur">0:00</span> / <span class="dur">0:00</span></span>
              <span class="grow"></span>
              <button class="pbtn" data-a="cc" aria-label="Altyazı ve ses">${icons.cc}</button>
              <button class="pbtn" data-a="settings" aria-label="Ayarlar">${icons.gear}<span class="lbl" hidden></span></button>
              <button class="pbtn hide-m" data-a="pip" aria-label="Resim içinde resim" hidden>${icons.pip}</button>
              <button class="pbtn" data-a="full" aria-label="Tam ekran">${icons.full}</button>
            </div>
          </div>
        </div>
        <div class="menu" role="menu"></div>
        <div class="p-osd"></div>
        <div class="p-next"></div>
        <div class="p-error"><div><h3>Video oynatılamadı</h3><p class="msg"></p><button class="btn btn-glass small" data-a="retry">Tekrar dene</button> <button class="btn btn-ghost small" data-a="close">Kapat</button></div></div>
      </div>`;
    const $ = (s) => this.root.querySelector(s);
    this.el = $(".player");
    this.v = $("video");
    this.menu = $(".menu");
    this.osd = $(".p-osd");
    this.seek = $(".p-seek");
    this.fill = $(".fill"); this.buf = $(".buf"); this.knob = $(".knob"); this.tip = $(".tip");
    this.cur = $(".cur"); this.dur = $(".dur");
    this.volInput = $(".vol input");
    this.qLabel = $('[data-a="settings"] .lbl');
    if (document.pictureInPictureEnabled) $('[data-a="pip"]').hidden = false;
  }

  /* ---------- Kaynak yükleme ---------- */
  loadNext() {
    this.destroyHls();
    this.srcIndex++;
    const src = this.opts.sources[this.srcIndex];
    if (!src) return this.showError("Bu yapımın hiçbir kaynağına ulaşılamadı. İnternet bağlantını kontrol et veya daha sonra tekrar dene.");
    this.el.classList.add("loading");
    this.el.classList.remove("error");
    const v = this.v;
    const canNativeHls = v.canPlayType("application/vnd.apple.mpegurl");

    if (src.type === "hls") {
      if (window.Hls && window.Hls.isSupported()) {
        this.mode = "hlsjs";
        const hls = (this.hls = new window.Hls({ capLevelToPlayerSize: false, startLevel: -1, enableWorker: true }));
        hls.on(window.Hls.Events.ERROR, (_, d) => {
          if (!d.fatal) return;
          if (d.type === window.Hls.ErrorTypes.MEDIA_ERROR && !this._recovered) { this._recovered = true; hls.recoverMediaError(); return; }
          console.warn("HLS hatası, sonraki kaynağa geçiliyor", d);
          this.loadNext();
        });
        hls.on(window.Hls.Events.MANIFEST_PARSED, () => this.ready());
        hls.on(window.Hls.Events.LEVEL_SWITCHED, () => this.updateQualityLabel());
        hls.on(window.Hls.Events.SUBTITLE_TRACKS_UPDATED, () => { hls.subtitleDisplay = true; });
        hls.loadSource(src.url);
        hls.attachMedia(v);
        return;
      }
      if (canNativeHls) { this.mode = "native-hls"; v.src = src.url; v.addEventListener("loadedmetadata", () => this.ready(), { once: true }); return; }
      return this.loadNext();
    }
    this.mode = "mp4";
    v.src = src.url;
    v.addEventListener("loadedmetadata", () => this.ready(), { once: true });
  }

  ready() {
    if (this._started) return;
    this._started = true;
    const { startAt } = this.opts;
    if (startAt > 5 && (!this.v.duration || startAt < this.v.duration - 10)) {
      this.v.currentTime = startAt;
      this.flash(`Kaldığın yerden: ${fmtTime(startAt)}`);
    }
    this.updateQualityLabel();
    const p = this.v.play();
    if (p && p.catch) p.catch(() => { this.el.classList.remove("loading"); this.setPlayIcons(); });
  }

  destroyHls() { if (this.hls) { this.hls.destroy(); this.hls = null; } this._started = false; this._recovered = false; }

  showError(msg) {
    this.el.classList.remove("loading");
    this.el.classList.add("error");
    this.root.querySelector(".p-error .msg").textContent = msg;
  }

  /* ---------- Olaylar ---------- */
  bind() {
    const v = this.v;
    const on = (ev, fn, t = v) => t.addEventListener(ev, fn);
    on("play", () => { this.setPlayIcons(); this.poke(); });
    on("pause", () => { this.setPlayIcons(); this.el.classList.remove("idle"); this.save(true); });
    on("waiting", () => this.el.classList.add("loading"));
    on("playing", () => this.el.classList.remove("loading"));
    on("canplay", () => this.el.classList.remove("loading"));
    on("timeupdate", () => { this.renderTime(); this.save(); });
    on("progress", () => this.renderBuffer());
    on("durationchange", () => this.renderTime());
    on("volumechange", () => this.renderVolume());
    on("loadedmetadata", () => this.updateQualityLabel());
    on("ended", () => { this.save(true); this.showNext(); });
    on("error", () => {
      if (this.mode === "hlsjs") return; // hls.js kendi hatalarını yönetir
      console.warn("Video hatası", v.error);
      this.loadNext();
    });

    this.el.addEventListener("click", (e) => {
      const b = e.target.closest("[data-a]");
      if (b) { e.stopPropagation(); this.action(b.dataset.a, b); return; }
      if (e.target.closest(".menu, .p-seek, .vol, .p-next")) return;
      if (this.menu.classList.contains("open")) { this.closeMenu(); return; }
      // Mobilde ilk dokunuş kontrolleri gösterir, masaüstünde tıklama oynat/duraklat
      if (matchMedia("(hover: none)").matches) { this.el.classList.toggle("idle"); if (!this.el.classList.contains("idle")) this.poke(); }
      else this.toggle();
    });
    // Çift dokunuşla ±10 sn
    let lastTap = 0;
    this.el.addEventListener("touchend", (e) => {
      if (e.target.closest("[data-a], .menu, .p-seek, .p-next")) return;
      const now = Date.now();
      if (now - lastTap < 300) {
        const x = e.changedTouches[0].clientX / this.el.clientWidth;
        if (x < 0.35) this.skip(-10); else if (x > 0.65) this.skip(10);
        e.preventDefault();
      }
      lastTap = now;
    });
    this.el.addEventListener("dblclick", (e) => { if (!e.target.closest("[data-a], .menu, .p-seek")) this.fullscreen(); });
    this.el.addEventListener("mousemove", () => this.poke());

    this.volInput.addEventListener("input", () => { v.volume = +this.volInput.value; v.muted = v.volume === 0; });

    // Zaman çizelgesi sürükleme
    const pos = (e) => { const r = this.seek.getBoundingClientRect(); return Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)); };
    this.seek.addEventListener("pointerdown", (e) => {
      if (!v.duration) return;
      this.seek.setPointerCapture(e.pointerId);
      this.seek.classList.add("drag");
      this.dragging = true;
      this.previewSeek(pos(e));
    });
    this.seek.addEventListener("pointermove", (e) => {
      const p = pos(e);
      this.tip.style.left = `${p * 100}%`;
      this.tip.textContent = fmtTime(p * (v.duration || 0));
      if (this.dragging) this.previewSeek(p);
    });
    const end = (e) => {
      if (!this.dragging) return;
      this.dragging = false;
      this.seek.classList.remove("drag");
      v.currentTime = pos(e) * v.duration;
      this.poke();
    };
    this.seek.addEventListener("pointerup", end);
    this.seek.addEventListener("pointercancel", end);
    this.seek.addEventListener("keydown", (e) => { if (e.key === "ArrowLeft") this.skip(-5); if (e.key === "ArrowRight") this.skip(5); });

    this.onKey = (e) => {
      if (e.target.matches("input, textarea")) return;
      const k = e.key.toLowerCase();
      if (k === " " || k === "k") { e.preventDefault(); this.toggle(); }
      else if (k === "arrowleft" || k === "j") this.skip(-10);
      else if (k === "arrowright" || k === "l") this.skip(10);
      else if (k === "arrowup") { v.volume = Math.min(1, v.volume + 0.1); this.flash(`Ses %${Math.round(v.volume * 100)}`); }
      else if (k === "arrowdown") { v.volume = Math.max(0, v.volume - 0.1); this.flash(`Ses %${Math.round(v.volume * 100)}`); }
      else if (k === "f") this.fullscreen();
      else if (k === "m") v.muted = !v.muted;
      else if (k === "escape" && !document.fullscreenElement) this.action("close");
      else return;
      this.poke();
    };
    document.addEventListener("keydown", this.onKey);
    this.onFs = () => { this.root.querySelector('[data-a="full"]').innerHTML = document.fullscreenElement ? icons.exitFull : icons.full; };
    document.addEventListener("fullscreenchange", this.onFs);
    this.onHide = () => { if (document.visibilityState === "hidden") this.save(true); };
    document.addEventListener("visibilitychange", this.onHide);
    window.addEventListener("pagehide", this.onHide);
  }

  action(a, btn) {
    const v = this.v;
    switch (a) {
      case "toggle": return this.toggle();
      case "rew": return this.skip(-10);
      case "fwd": return this.skip(10);
      case "mute": v.muted = !v.muted; if (!v.muted && v.volume === 0) v.volume = 0.6; return;
      case "full": return this.fullscreen();
      case "pip": return (document.pictureInPictureElement ? document.exitPictureInPicture() : v.requestPictureInPicture()).catch(() => {});
      case "settings": return this.openMenu("main");
      case "cc": return this.openMenu("cc");
      case "retry": this.srcIndex = -1; this._started = false; this.opts.startAt = v.currentTime || this.opts.startAt; return this.loadNext();
      case "close": this.save(true); return this.opts.onClose?.();
      case "next": return this.opts.next?.go();
      case "cancel-next": clearInterval(this.nextTimer); this.root.querySelector(".p-next").classList.remove("show"); return;
      case "menu": return this.menuAction(btn);
    }
  }

  toggle() { this.v.paused ? this.v.play().catch(() => {}) : this.v.pause(); }
  skip(s) { if (!this.v.duration) return; this.v.currentTime = Math.min(this.v.duration, Math.max(0, this.v.currentTime + s)); this.flash(s > 0 ? `+${s} sn` : `${s} sn`); }

  async fullscreen() {
    const v = this.v;
    try {
      if (document.fullscreenElement) { await document.exitFullscreen(); return; }
      if (this.el.requestFullscreen) {
        await this.el.requestFullscreen({ navigationUI: "hide" });
        try { await screen.orientation.lock("landscape"); } catch {}
      } else if (v.webkitEnterFullscreen) v.webkitEnterFullscreen(); // iPhone
    } catch { if (v.webkitEnterFullscreen) v.webkitEnterFullscreen(); }
  }

  poke() {
    this.el.classList.remove("idle");
    clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => { if (!this.v.paused && !this.menu.classList.contains("open") && !this.dragging) this.el.classList.add("idle"); }, 3200);
  }

  flash(text) { this.osd.textContent = text; this.osd.classList.add("show"); clearTimeout(this.osdT); this.osdT = setTimeout(() => this.osd.classList.remove("show"), 900); }

  setPlayIcons() {
    const icon = this.v.paused ? icons.play : icons.pause;
    this.root.querySelectorAll('[data-a="toggle"]').forEach((b) => (b.innerHTML = icon));
  }

  previewSeek(p) { this.fill.style.width = this.knob.style.left = `${p * 100}%`; this.cur.textContent = fmtTime(p * this.v.duration); }

  renderTime() {
    const v = this.v;
    if (this.dragging || !v.duration) return;
    const p = v.currentTime / v.duration;
    this.fill.style.width = this.knob.style.left = `${p * 100}%`;
    this.cur.textContent = fmtTime(v.currentTime);
    this.dur.textContent = fmtTime(v.duration);
    this.seek.setAttribute("aria-valuenow", Math.floor(v.currentTime));
  }
  renderBuffer() {
    const v = this.v;
    if (!v.duration || !v.buffered.length) return;
    let end = 0;
    for (let i = 0; i < v.buffered.length; i++) if (v.buffered.start(i) <= v.currentTime + 1) end = Math.max(end, v.buffered.end(i));
    this.buf.style.width = `${(end / v.duration) * 100}%`;
  }
  renderVolume() {
    const v = this.v;
    this.root.querySelector('[data-a="mute"]').innerHTML = v.muted || v.volume === 0 ? icons.mute : icons.vol;
    this.volInput.value = v.muted ? 0 : v.volume;
  }

  save(force = false) {
    const v = this.v;
    if (!v.duration || !isFinite(v.duration)) return;
    const now = Date.now();
    if (!force && now - this.lastSave < 5000) return;
    this.lastSave = now;
    this.opts.onProgress?.(v.currentTime, v.duration);
  }

  /* ---------- Kalite / ses / altyazı ---------- */
  qualities() {
    if (this.mode === "hlsjs" && this.hls) {
      const seen = new Map();
      this.hls.levels.forEach((l, i) => { if (l.height && (!seen.has(l.height) || l.bitrate > this.hls.levels[seen.get(l.height)].bitrate)) seen.set(l.height, i); });
      return [...seen.entries()].sort((a, b) => b[0] - a[0]).map(([h, i]) => ({ label: qualityLabel(h), index: i, height: h }));
    }
    return [];
  }

  updateQualityLabel() {
    let txt = "";
    if (this.mode === "hlsjs" && this.hls && this.hls.currentLevel >= 0) {
      const h = this.hls.levels[this.hls.currentLevel]?.height;
      if (h >= 2160) txt = "4K"; else if (h >= 1080) txt = "HD";
    } else if (this.v.videoHeight >= 1080) txt = this.v.videoHeight >= 2160 ? "4K" : "HD";
    this.qLabel.hidden = !txt;
    this.qLabel.textContent = txt;
  }

  audioTracks() {
    if (this.mode === "hlsjs" && this.hls) return this.hls.audioTracks.map((t, i) => ({ i, label: t.name || t.lang || `Ses ${i + 1}`, lang: t.lang, sel: this.hls.audioTrack === i }));
    const at = this.v.audioTracks;
    if (at && at.length) return [...at].map((t, i) => ({ i, label: t.label || t.language || `Ses ${i + 1}`, lang: t.language, sel: t.enabled }));
    return [];
  }

  subtitleTracks() {
    if (this.mode === "hlsjs" && this.hls) return this.hls.subtitleTracks.map((t, i) => ({ i, label: t.name || t.lang || `Altyazı ${i + 1}`, sel: this.hls.subtitleTrack === i }));
    return [...this.v.textTracks].filter((t) => t.kind === "subtitles" || t.kind === "captions").map((t, i) => ({ i, label: t.label || t.language || `Altyazı ${i + 1}`, sel: t.mode === "showing" }));
  }

  openMenu(view) {
    const v = this.v;
    let html = "";
    if (view === "main") {
      const q = this.qualities();
      const qNow = this.mode === "hlsjs" && this.hls
        ? (this.hls.autoLevelEnabled ? `Otomatik${this.hls.currentLevel >= 0 ? ` (${qualityLabel(this.hls.levels[this.hls.currentLevel].height)})` : ""}` : qualityLabel(this.hls.levels[this.hls.currentLevel]?.height || 0))
        : this.mode === "native-hls" ? "Otomatik" : v.videoHeight ? `${qualityLabel(v.videoHeight)}` : "—";
      html = `<h4>Ayarlar</h4>
        <button data-a="menu" data-go="quality"><span>Kalite</span><span class="sub">${qNow}${q.length ? " ›" : ""}</span></button>
        <button data-a="menu" data-go="speed"><span>Oynatma hızı</span><span class="sub">${v.playbackRate === 1 ? "Normal" : v.playbackRate + "x"} ›</span></button>`;
    } else if (view === "quality") {
      const q = this.qualities();
      html = `<button class="back" data-a="menu" data-go="main">‹ Kalite</button>`;
      if (q.length) {
        const auto = this.hls.autoLevelEnabled;
        html += `<button data-a="menu" data-q="-1" class="${auto ? "sel" : ""}"><span>Otomatik <span class="sub">internet hızına göre</span></span></button>`;
        html += q.map((x) => `<button data-a="menu" data-q="${x.index}" class="${!auto && this.hls.currentLevel === x.index ? "sel" : ""}">${x.label}</button>`).join("");
        html += `<div class="note">Bu kaynakta yalnızca listelenen çözünürlükler mevcut.</div>`;
      } else if (this.mode === "native-hls") {
        html += `<button class="sel">Otomatik</button><div class="note">Bu cihazda kalite, internet hızına göre sistem tarafından otomatik ayarlanır.</div>`;
      } else {
        html += `<button class="sel">${v.videoHeight ? qualityLabel(v.videoHeight) : "Kaynak"} <span class="sub">tek kalite</span></button><div class="note">Bu yapımın kaynağı tek çözünürlükte yayınlanıyor; daha yüksek bir seçenek sunulmuyor.</div>`;
      }
    } else if (view === "speed") {
      html = `<button class="back" data-a="menu" data-go="main">‹ Oynatma hızı</button>` +
        SPEEDS.map((s) => `<button data-a="menu" data-rate="${s}" class="${v.playbackRate === s ? "sel" : ""}">${s === 1 ? "Normal" : s + "x"}</button>`).join("");
    } else if (view === "cc") {
      const subs = this.subtitleTracks();
      const auds = this.audioTracks();
      const anySub = subs.some((s) => s.sel);
      html = `<h4>Altyazı</h4><button data-a="menu" data-sub="-1" class="${anySub ? "" : "sel"}">Kapalı</button>` +
        (subs.length ? subs.map((s) => `<button data-a="menu" data-sub="${s.i}" class="${s.sel ? "sel" : ""}">${esc(s.label)}</button>`).join("") : `<div class="note">Bu yapım için altyazı bulunmuyor.</div>`);
      html += `<h4>Ses dili</h4>` +
        (auds.length > 1 ? auds.map((a) => `<button data-a="menu" data-aud="${a.i}" class="${a.sel ? "sel" : ""}">${esc(a.label)}</button>`).join("") : `<div class="note">Tek ses kanalı (orijinal).</div>`);
    }
    this.menu.innerHTML = html;
    this.menu.classList.add("open");
    this.el.classList.remove("idle");
    clearTimeout(this.idleTimer);
  }

  menuAction(b) {
    const d = b.dataset;
    const v = this.v;
    if (d.go) return this.openMenu(d.go);
    if (d.q !== undefined && this.hls) {
      const i = +d.q;
      if (i === -1) { this.hls.currentLevel = -1; this.flash("Kalite: Otomatik"); }
      else { this.hls.currentLevel = i; this.flash(`Kalite: ${qualityLabel(this.hls.levels[i].height)}`); }
      return this.closeMenu();
    }
    if (d.rate) { v.playbackRate = +d.rate; this.flash(`Hız: ${+d.rate === 1 ? "Normal" : d.rate + "x"}`); return this.closeMenu(); }
    if (d.sub !== undefined) {
      const i = +d.sub;
      if (this.mode === "hlsjs" && this.hls) { this.hls.subtitleTrack = i; this.hls.subtitleDisplay = i >= 0; }
      else [...v.textTracks].filter((t) => t.kind === "subtitles" || t.kind === "captions").forEach((t, j) => (t.mode = j === i ? "showing" : "disabled"));
      return this.closeMenu();
    }
    if (d.aud !== undefined) {
      const i = +d.aud;
      if (this.mode === "hlsjs" && this.hls) this.hls.audioTrack = i;
      else if (v.audioTracks) [...v.audioTracks].forEach((t, j) => (t.enabled = j === i));
      return this.closeMenu();
    }
  }
  closeMenu() { this.menu.classList.remove("open"); this.poke(); }

  /* ---------- Sıradaki ---------- */
  showNext() {
    const next = this.opts.next;
    this.opts.onEnded?.();
    if (!next) return;
    const box = this.root.querySelector(".p-next");
    let n = 8;
    const render = () => (box.innerHTML = `<div class="notice ok" style="background:rgba(20,20,26,.95)"><div><b>Sıradaki: ${esc(next.title)}</b><br/>${n} saniye içinde başlıyor<div class="actions" style="margin-top:10px"><button class="btn btn-primary small" data-a="next">${icons.play} Şimdi izle</button><button class="btn btn-ghost small" data-a="cancel-next">İptal</button></div></div></div>`);
    render();
    box.classList.add("show");
    this.el.classList.remove("idle");
    this.nextTimer = setInterval(() => { n--; if (n <= 0) { clearInterval(this.nextTimer); next.go(); } else render(); }, 1000);
  }

  destroy() {
    this.save(true);
    clearInterval(this.nextTimer);
    clearTimeout(this.idleTimer);
    document.removeEventListener("keydown", this.onKey);
    document.removeEventListener("fullscreenchange", this.onFs);
    document.removeEventListener("visibilitychange", this.onHide);
    window.removeEventListener("pagehide", this.onHide);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    this.destroyHls();
    this.v.removeAttribute("src");
    this.v.load();
  }
}
