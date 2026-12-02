// AI Stüdyo — Aşama 1 durumu:
// Hikâye taslağı yazma/kaydetme ÇALIŞIR. Yapay zekâ üretimi (senaryo, görsel,
// video, ses) henüz bağlı DEĞİL; arayüz bunu açıkça gösterir, sahte sonuç üretmez.
import { store } from "../store.js";
import { esc, icons, toast, requireLogin } from "../ui.js";

const KINDS = [
  ["film", "Sıfırdan film", "Uzun metraj hikâye"],
  ["dizi", "Dizi", "Bölümlere ayrılmış hikâye"],
  ["dikey", "Dikey mini dizi", "9:16, 1-5 dk bölümler"],
  ["kisa", "Kısa film", "Tek bölüm, kısa süre"],
  ["fragman", "Fragman", "Tanıtım videosu"],
  ["muzik", "Müzik videosu", "Şarkıya eşlik eden görüntü"],
  ["animasyon", "Animasyon", "Çizgi / 3D stil"],
  ["foto", "Fotoğraftan sahne", "Rızalı fotoğraf ile"],
  ["metin", "Metinden video", "Tek sahne üretimi"],
  ["gelistir", "Mevcut videoyu geliştir", "Kalite / renk / ses"],
  ["senaryo", "Senaryodan film", "Hazır senaryonu yükle"]
];

const SERVICES = [
  ["Senaryo motoru (LLM)", "Uygulama içinden hikâye → senaryo üretimi", "no", "Aşama 3"],
  ["Sahne görselleri (Pollinations)", "Dizi sahneleri ve afişler, GitHub otomasyonuyla üretiliyor", "part", "Çalışıyor · ücretsiz kota sınırlı"],
  ["Video üretim (Veo / Runway / Kling / Luma…)", "Ortak sağlayıcı arayüzü + kuyruk", "no", "Aşama 4"],
  ["Türkçe AI seslendirme (Edge nöral)", "Karakter sesleri, duyguya göre ton, altyazı", "ok", "Çalışıyor"],
  ["Montaj / dışa aktarma", "Zaman çizelgesi, birleştirme, HLS çıktısı", "no", "Aşama 5"],
  ["Hesap & veri (Firebase)", "Giriş, geçmiş, taslak senkronu", "wait", "Yapılandırma bekliyor"],
  ["Ödeme & kredi", "Kredi paketleri, doğrulanmış ödeme", "no", "Aşama 7"]
];

export async function render(app, _p, query) {
  const editing = query.get("p") ? store.projects().find((x) => x.id === query.get("p")) : null;
  let kind = editing?.kindId || "dizi";

  const draw = () => {
    const firebaseOn = store.mode === "firebase";
    app.innerHTML = `<div class="page">
      <section class="studio-hero">
        <span class="eyebrow"><i></i>DREAMFLIX AI Stüdyo</span>
        <h1 style="margin:16px 0 12px">Yapay Zekâ ile Film Oluştur</h1>
        <p>Hikâyeni yaz; yapay zekâ onu senaryoya, karakterlere, sahnelere, Türkçe seslendirmeye ve videoya dönüştürsün. Üretim servisleri bağlanana kadar hikâyelerini taslak olarak hazırlayıp saklayabilirsin.</p>
      </section>

      <div class="notice" style="margin-bottom:26px"><span class="dot"></span><div><b>İlk AI dizi yayında: <a href="#/yapim/golgedeki-varis" style="color:#9fb8ff">Gölgedeki Varis</a>.</b> Sahne görselleri ve Türkçe seslendirme yapay zekâ ile üretildi. Uygulama içinden kendi hikâyenden otomatik üretim ise henüz bağlı değil; taslağını şimdiden kaydedebilirsin.</div></div>

      <h2 style="font-size:20px;margin-bottom:14px">Ne oluşturmak istiyorsun?</h2>
      <div class="chips" style="flex-wrap:wrap;margin-bottom:22px">
        ${KINDS.map(([id, name]) => `<button class="chip ${kind === id ? "on" : ""}" data-kind="${id}">${esc(name)}</button>`).join("")}
      </div>

      <form class="tile" style="padding:clamp(18px,3vw,28px);margin-bottom:34px" id="draftForm">
        <div class="field"><label for="d-title">Yapım adı</label><input class="input" id="d-title" name="title" maxlength="120" placeholder="Örn. Boğazın Gölgesi" value="${esc(editing?.title || "")}" /></div>
        <div class="field"><label for="d-story">Hikâyen</label><textarea class="input" id="d-story" name="story" rows="7" maxlength="8000" placeholder="İstanbul'da geçen, mafya, aşk ve intikam konulu, 10 bölümlük bir dizi. Ana karakterin adı Emir…">${esc(editing?.story || "")}</textarea></div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:14px">
          <div class="field"><label for="d-eps">Bölüm sayısı</label><input class="input" id="d-eps" name="episodes" type="number" min="1" max="100" value="${esc(editing?.episodes || (kind === "dizi" || kind === "dikey" ? 10 : 1))}" /></div>
          <div class="field"><label for="d-style">Görsel stil</label><select class="input" id="d-style" name="style">
            ${["Gerçekçi sinema", "Animasyon", "Fantastik", "Aksiyon", "Belgesel"].map((s) => `<option ${editing?.style === s ? "selected" : ""}>${s}</option>`).join("")}</select></div>
          <div class="field"><label for="d-ratio">Görüntü oranı</label><select class="input" id="d-ratio" name="ratio">
            ${[["16:9", "16:9 yatay"], ["9:16", "9:16 dikey"], ["1:1", "1:1 kare"]].map(([v, l]) => `<option value="${v}" ${(editing?.ratio || (kind === "dikey" ? "9:16" : "16:9")) === v ? "selected" : ""}>${l}</option>`).join("")}</select></div>
        </div>
        <div class="form-error" role="alert"></div>
        <div class="actions">
          <button class="btn btn-glass" type="submit">${editing ? "Taslağı güncelle" : "Taslak olarak kaydet"}</button>
          <button class="btn btn-grad" type="button" disabled title="Senaryo motoru bağlandığında açılır">${icons.spark} AI ile yapım planı oluştur</button>
        </div>
        <p style="color:var(--dim);font-size:13px;margin:10px 0 0">Taslaklar ${firebaseOn ? "hesabına (bulut)" : "bu cihaza"} kaydedilir ve Alanım › Taslak projelerim altında görünür.</p>
      </form>

      <h2 style="font-size:20px;margin-bottom:14px">Servis durumu</h2>
      <div class="tile" style="padding:6px 10px;overflow-x:auto;margin-bottom:30px">
        <table class="status-table"><thead><tr><th>Modül</th><th>Kapsam</th><th>Durum</th></tr></thead><tbody>
        ${SERVICES.map(([n, d, s, note]) => {
          const st = n.startsWith("Hesap") && firebaseOn ? ["ok", "Bağlı"] : s === "ok" ? ["ok", note] : s === "part" ? ["wait", note] : s === "wait" ? ["wait", note] : ["no", `Bağlı değil · ${note}`];
          return `<tr><td><b>${esc(n)}</b></td><td style="color:var(--muted)">${esc(d)}</td><td><span class="pill ${st[0]}">${esc(st[1])}</span></td></tr>`;
        }).join("")}
        </tbody></table>
      </div>
    </div>`;
  };
  draw();

  app.addEventListener("click", (e) => {
    const k = e.target.closest("[data-kind]");
    if (!k) return;
    const form = app.querySelector("#draftForm");
    const keep = { title: form.title.value, story: form.story.value };
    kind = k.dataset.kind;
    draw();
    const f2 = app.querySelector("#draftForm");
    f2.title.value = keep.title; f2.story.value = keep.story;
  });
  app.addEventListener("submit", (e) => {
    e.preventDefault();
    const f = e.target;
    const err = f.querySelector(".form-error");
    if (!requireLogin("Taslak kaydetmek için giriş yap.")) return;
    if (f.story.value.trim().length < 20) { err.textContent = "Hikâyeni biraz daha detaylı yaz (en az 20 karakter)."; return; }
    const saved = store.saveProject({
      id: editing?.id,
      kindId: kind,
      kind: KINDS.find((x) => x[0] === kind)?.[1] || kind,
      title: f.title.value.trim() || "Adsız proje",
      story: f.story.value.trim(),
      episodes: Math.max(1, Math.min(100, +f.episodes.value || 1)),
      style: f.style.value,
      ratio: f.ratio.value
    });
    if (saved) { toast("Taslak kaydedildi"); location.hash = `#/studyo?p=${saved.id}`; }
  });
}
