# Entegrasyonlar ve eksik servisler

Bu belge, hangi özelliğin hangi dış servise ihtiyaç duyduğunu ve şu anki bağlantı durumunu listeler.

## Mimari ilke
- GitHub Pages yalnızca **statik** dosya sunar; gizli anahtar barındıramaz.
- Tüm AI/ödeme anahtarları **Firebase Cloud Functions** (veya eşdeğeri sunucu) ortam değişkenlerinde tutulur. İstemci yalnızca kendi fonksiyonlarımızı çağırır.
- Video üretimi uzun sürer → istek Firestore `jobs` koleksiyonuna yazılır, Cloud Function sağlayıcıya gönderir, durum (Hazırlanıyor → Senaryo → Görseller → Video → Ses → Montaj → Tamamlandı / Hata) kullanıcıya gerçek zamanlı yansır.
- Sağlayıcı bağımsızlık: her video servisi aynı arayüzü uygular: `estimateCost(spec)`, `submit(spec)`, `poll(jobId)`, `fetchResult(jobId)`.

## Durum tablosu

| Modül | Gereken | Durum |
|---|---|---|
| Hesap, geçmiş, listeler | Firebase Auth + Firestore | Kod hazır, **yapılandırma bekliyor** (`js/config.js`) |
| Video yayını | HLS/DASH + CDN | Test kataloğu dış CDN'lerden; kendi içerik için Firebase Storage/Cloud Storage + transcode (Aşama 6) |
| Senaryo motoru | LLM API (sunucu tarafı) | Bağlı değil — Aşama 3 |
| Karakter görselleri | Görsel üretim API (referans/seed desteği) | Bağlı değil — Aşama 4 |
| Video üretimi | Google Veo, Runway, Kling, Luma, Pika vb. | Bağlı değil — Aşama 4; güncel API erişimi, fiyat, limit ve ticari kullanım şartları o aşamada doğrulanacak |
| Türkçe seslendirme | Türkçe destekli TTS API | Bağlı değil — Aşama 4 |
| Ödeme / kredi | Ödeme sağlayıcısı (ör. iyzico, Stripe) + sunucu doğrulaması | Bağlı değil — Aşama 7 |
| Bildirimler | Firebase Cloud Messaging | Bağlı değil |

## Güvenlik ve rıza
- Fotoğraftan karakter: yükleyen kişinin kendisi olduğunu / izni olduğunu onaylayan rıza adımı zorunlu olacak.
- Gerçek kişilerin yüz ve sesi izinsiz taklit edilmeyecek; ses klonlama yalnızca kendi sesi için ve doğrulamalı.
- Yayın öncesi moderasyon + şikâyet/telif bildirimi (Aşama 6).
