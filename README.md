# DREAMFLIX AI

**Hayal Et. Oluştur. İzle.** — Yapay zekâ destekli film, dizi ve içerik üretim platformu.

Canlı adres (GitHub Pages açıldığında): https://duygusalbilal-cyber.github.io/DREAMFLIX-AI/

## Yeni: AI Dikey Dizi — *Gölgedeki Varis* (v0.2.0)
- 6 bölümlük, yapay zekâ ile yazılmış orijinal mafya/intikam/aşk dizisi (`data/series/golgedeki-varis.json`)
- TikTok tarzı dikey 9:16 oynatıcı: kaydırarak bölüm geçişi, otomatik sonraki bölüm, kaldığın yerden devam, bölüm listesi, beğen / listem / takip / yorum / paylaş
- Sahneler: özgün AI çizimleri + kamera hareketleri + yağmur/sis/toz efektleri + **ücretsiz** Türkçe sentetik ses (cihazın kendi sesi) + altyazı
- Gerçek AI video: `tools/colab/dreamflix_klip_uretici.ipynb` ile Google Colab'ın ücretsiz GPU'sunda Wan 2.1 modeliyle üretilir; `media/clips/<dizi>/e<bölüm>-s<sahne>.mp4` olarak eklenince oynatıcı çizim yerine klibi otomatik kullanır

## Durum: Aşama 1 (v0.1.0)

| Özellik | Durum |
|---|---|
| Premium koyu tema, ayrı mobil (alt sekme) ve masaüstü (üst menü) düzeni | ✅ |
| Hesap: kayıt / giriş / çıkış | ✅ Yerel mod · Firebase yapılandırılınca bulut |
| Ana sayfa: sinematik hero döngüsü, Sana Özel, Günün Önerisi, Trend, Top 10, tür rafları | ✅ |
| Kategoriler: 15 tür + Film/Dizi + Yerli/Uluslararası filtresi | ✅ |
| Arama (Türkçe karakter duyarsız) | ✅ |
| Yapım detayı: Listeme ekle, Favori, Paylaş, Benzer yapımlar, lisans bilgisi | ✅ |
| Özel video oynatıcı: HLS uyarlanabilir akış, gerçek kalite listesi, altyazı, ses dili, hız, ±10 sn, çift dokunuş, tam ekran, PiP, klavye kısayolları | ✅ |
| Kaldığın yerden devam, izleme geçmişi, sıradaki yapım geri sayımı | ✅ |
| Alanım: devam et, favoriler, listem, öneriler, taslak projeler, geçmiş | ✅ |
| AI Stüdyo: hikâye taslağı yazma / kaydetme / düzenleme | ✅ |
| AI Stüdyo: senaryo, görsel, video, ses üretimi | ⛔ Servis bağlı değil (sahte sonuç gösterilmez) |

### Dürüstlük kuralları (kodda uygulanıyor)
- Oynatıcı yalnızca kaynakta **gerçekten bulunan** çözünürlükleri listeler. MP4 kaynaklar "tek kalite" olarak gösterilir.
- iPhone Safari yerel HLS kullanır; orada kalite sistem tarafından otomatik ayarlanır ve böyle yazılır.
- "En Çok İzlenenler" gerçek izlenme verisi gerektirir; o gelene kadar raf **Editörün Top 10** adını taşır.
- AI üretim butonları servis bağlanana kadar devre dışıdır.

## Katalog
`data/catalog.json` — şu an yalnızca Blender Foundation'ın Creative Commons lisanslı açık filmleri (Tears of Steel, Sintel, Big Buck Bunny, Elephants Dream). Lisanslı Türk/yabancı film ve dizi yayınlamak için içerik sahiplerinden yayın hakkı gerekir; aynı şema Firestore `titles` koleksiyonuna taşınacak.

## Firebase bağlama (bulut hesap + cihazlar arası senkron)
1. https://console.firebase.google.com → proje oluştur → Web uygulaması ekle.
2. Authentication → Sign-in method → **E-posta/Şifre**'yi aç. Authorized domains'e `duygusalbilal-cyber.github.io` ekle.
3. Firestore Database oluştur → Rules sekmesine `firestore.rules` içeriğini yapıştır → Yayınla.
4. `js/config.js` içindeki `firebaseConfig` alanlarını doldur.

## Yol haritası
1. **Aşama 1** — tasarım, hesap, ana sayfa, kategoriler, detay, gerçek oynatma ✅
2. **Aşama 2** — dikey 9:16 kısa dizi oynatıcı, bölüm sistemi, dizi takibi, gelişmiş öneriler
3. **Aşama 3** — AI senaryo motoru (sunucu tarafı LLM), karakter tasarımı, karakter kütüphanesi, hikâye hafızası
4. **Aşama 4** — görsel/video üretim sağlayıcıları (ortak arayüz + kuyruk), sahne yönetmeni, Türkçe TTS
5. **Aşama 5** — montaj stüdyosu, fragman, kalite geliştirme
6. **Aşama 6** — yayınlama + moderasyon, sosyal özellikler, yapımcı profilleri
7. **Aşama 7** — abonelik, AI kredi, ödeme, yönetim paneli

Ayrıntılar: [docs/ENTEGRASYONLAR.md](docs/ENTEGRASYONLAR.md)

## Yapı
```
index.html            uygulama kabuğu
css/app.css           tasarım sistemi
js/app.js             yönlendirici
js/store.js           hesap + kullanıcı verisi (yerel / Firebase)
js/catalog.js         katalog, arama, öneriler
js/player.js          özel video oynatıcı (hls.js)
js/views/*.js         sayfalar
data/catalog.json     test kataloğu
firestore.rules       veri güvenlik kuralları
```
Derleme adımı yok; GitHub Pages doğrudan yayınlar.
