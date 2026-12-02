// DREAMFLIX AI — yapılandırma
// Firebase bağlamak için: Firebase konsolunda Web uygulaması oluştur, aşağıdaki
// alanları doldur, Authentication > E-posta/Şifre'yi aç ve firestore.rules
// dosyasını yayınla. Bu değerler gizli anahtar DEĞİLDİR (Firebase web config
// herkese açık olacak şekilde tasarlanmıştır; güvenliği Firestore kuralları sağlar).
// Gizli API anahtarları (video/ses/LLM servisleri) ASLA buraya yazılmaz —
// bunlar Cloud Functions ortam değişkenlerinde tutulur (bkz. docs/ENTEGRASYONLAR.md).
export const firebaseConfig = {
  apiKey: "",
  authDomain: "",
  projectId: "",
  storageBucket: "",
  messagingSenderId: "",
  appId: ""
};

export const FIREBASE_SDK = "https://www.gstatic.com/firebasejs/10.12.2";

export const isFirebaseConfigured = () =>
  Boolean(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId);

export const APP = {
  name: "DREAMFLIX AI",
  slogan: "Hayal Et. Oluştur. İzle.",
  version: "0.2.0 — Aşama 2 (AI dikey dizi)"
};
