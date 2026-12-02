// Hesap ve kullanıcı verisi katmanı.
// İki arka uç: Firebase (yapılandırılmışsa, cihazlar arası senkron) veya
// Yerel mod (yalnızca bu tarayıcı). Arayüz her ikisinde de aynıdır.
import { firebaseConfig, FIREBASE_SDK, isFirebaseConfigured } from "./config.js";

const LS_USERS = "df_users_v1";
const LS_SESSION = "df_session_v1";
const dataKey = (uid) => `df_data_v1_${uid}`;

const emptyData = () => ({ progress: {}, favorites: [], myList: [], history: [], projects: [], following: [], likes: [], seriesPos: {}, comments: {}, prefs: {} });

const listeners = new Set();
const state = { user: null, data: emptyData(), mode: "local", ready: false };

const emit = () => listeners.forEach((fn) => { try { fn(state); } catch (e) { console.error(e); } });

function readJSON(key, fallback) {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch { return fallback; }
}
function writeJSON(key, v) {
  try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) { console.warn("Depolama yazılamadı", e); }
}

async function sha256(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
const randomId = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));

const ERR_TR = {
  "auth/email-already-in-use": "Bu e-posta ile zaten bir hesap var.",
  "auth/invalid-email": "Geçerli bir e-posta adresi gir.",
  "auth/weak-password": "Şifre en az 6 karakter olmalı.",
  "auth/invalid-credential": "E-posta veya şifre hatalı.",
  "auth/wrong-password": "E-posta veya şifre hatalı.",
  "auth/user-not-found": "E-posta veya şifre hatalı.",
  "auth/too-many-requests": "Çok fazla deneme yapıldı. Biraz sonra tekrar dene.",
  "auth/network-request-failed": "İnternet bağlantısı kurulamadı."
};
const fail = (code) => { const e = new Error(ERR_TR[code] || "Beklenmeyen bir hata oluştu."); e.code = code; return e; };

/* ---------------- Yerel arka uç ---------------- */
const local = {
  async init() {
    const s = readJSON(LS_SESSION, null);
    const users = readJSON(LS_USERS, {});
    const u = s && Object.values(users).find((x) => x.uid === s.uid);
    if (u) { state.user = { uid: u.uid, name: u.name, email: u.email }; state.data = { ...emptyData(), ...readJSON(dataKey(u.uid), {}) }; }
  },
  async signUp(name, email, pass) {
    email = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw fail("auth/invalid-email");
    if (pass.length < 6) throw fail("auth/weak-password");
    const users = readJSON(LS_USERS, {});
    if (users[email]) throw fail("auth/email-already-in-use");
    const salt = randomId();
    const u = { uid: randomId(), name: name.trim() || email.split("@")[0], email, salt, hash: await sha256(salt + pass), created: Date.now() };
    users[email] = u; writeJSON(LS_USERS, users);
    writeJSON(LS_SESSION, { uid: u.uid });
    state.user = { uid: u.uid, name: u.name, email }; state.data = emptyData();
  },
  async signIn(email, pass) {
    email = email.trim().toLowerCase();
    const u = readJSON(LS_USERS, {})[email];
    if (!u || (await sha256(u.salt + pass)) !== u.hash) throw fail("auth/invalid-credential");
    writeJSON(LS_SESSION, { uid: u.uid });
    state.user = { uid: u.uid, name: u.name, email }; state.data = { ...emptyData(), ...readJSON(dataKey(u.uid), {}) };
  },
  async signOut() { localStorage.removeItem(LS_SESSION); state.user = null; state.data = emptyData(); },
  async save() { if (state.user) writeJSON(dataKey(state.user.uid), state.data); }
};

/* ---------------- Firebase arka ucu ---------------- */
const fb = {
  sdk: null,
  async load() {
    const [app, auth, fs] = await Promise.all([
      import(`${FIREBASE_SDK}/firebase-app.js`),
      import(`${FIREBASE_SDK}/firebase-auth.js`),
      import(`${FIREBASE_SDK}/firebase-firestore.js`)
    ]);
    const a = app.initializeApp(firebaseConfig);
    this.sdk = { auth, fs, A: auth.getAuth(a), D: fs.getFirestore(a) };
  },
  async init() {
    await this.load();
    const { auth, A } = this.sdk;
    await new Promise((resolve) => {
      let first = true;
      auth.onAuthStateChanged(A, async (u) => {
        if (u) { state.user = { uid: u.uid, name: u.displayName || u.email.split("@")[0], email: u.email }; await this.pull(); }
        else { state.user = null; state.data = emptyData(); }
        if (first) { first = false; resolve(); } else emit();
      });
    });
  },
  async pull() {
    const { fs, D } = this.sdk;
    try {
      const snap = await fs.getDoc(fs.doc(D, "users", state.user.uid));
      state.data = { ...emptyData(), ...(snap.exists() ? snap.data().data || {} : {}) };
    } catch (e) { console.warn("Firestore okunamadı", e); state.data = emptyData(); }
  },
  async signUp(name, email, pass) {
    const { auth, A } = this.sdk;
    try {
      const cred = await auth.createUserWithEmailAndPassword(A, email.trim(), pass);
      if (name.trim()) await auth.updateProfile(cred.user, { displayName: name.trim() });
      state.user = { uid: cred.user.uid, name: name.trim() || email.split("@")[0], email: cred.user.email };
      state.data = emptyData(); await this.save(true);
    } catch (e) { throw fail(e.code); }
  },
  async signIn(email, pass) {
    const { auth, A } = this.sdk;
    try { await auth.signInWithEmailAndPassword(A, email.trim(), pass); } catch (e) { throw fail(e.code); }
  },
  async resetPassword(email) {
    const { auth, A } = this.sdk;
    try { await auth.sendPasswordResetEmail(A, email.trim()); } catch (e) { throw fail(e.code); }
  },
  async signOut() { await this.sdk.auth.signOut(this.sdk.A); },
  _t: null,
  async save(now = false) {
    if (!state.user) return;
    const run = async () => {
      const { fs, D } = this.sdk;
      try { await fs.setDoc(fs.doc(D, "users", state.user.uid), { name: state.user.name, data: state.data, updatedAt: fs.serverTimestamp() }, { merge: true }); }
      catch (e) { console.warn("Firestore yazılamadı", e); }
    };
    clearTimeout(this._t);
    if (now) return run();
    this._t = setTimeout(run, 2500);
  }
};

let backend = local;

export const store = {
  get user() { return state.user; },
  get data() { return state.data; },
  get mode() { return state.mode; },
  onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },

  async init() {
    if (isFirebaseConfigured()) {
      try { await fb.init(); backend = fb; state.mode = "firebase"; }
      catch (e) { console.error("Firebase başlatılamadı, yerel moda geçildi", e); backend = local; state.mode = "local"; await local.init(); }
    } else { await local.init(); }
    state.ready = true; emit();
  },
  async signUp(n, e, p) { await backend.signUp(n, e, p); emit(); },
  async signIn(e, p) { await backend.signIn(e, p); emit(); },
  async signOut() { await backend.signOut(); emit(); },
  canResetPassword() { return backend === fb; },
  async resetPassword(e) { if (backend === fb) return fb.resetPassword(e); throw new Error("Yerel modda şifre sıfırlama yok."); },

  /* İzleme ilerlemesi */
  getProgress(id) { return state.data.progress[id] || null; },
  setProgress(id, t, d) {
    if (!state.user || !d || !isFinite(d)) return;
    const done = t / d > 0.95;
    state.data.progress[id] = { t: done ? 0 : Math.floor(t), d: Math.floor(d), done, at: Date.now() };
    state.data.history = [{ id, at: Date.now() }, ...state.data.history.filter((h) => h.id !== id)].slice(0, 200);
    backend.save();
  },
  flush() { if (state.user) backend.save(true); },
  continueWatching() {
    return Object.entries(state.data.progress)
      .filter(([, p]) => !p.done && p.t > 5)
      .sort((a, b) => b[1].at - a[1].at)
      .map(([id, p]) => ({ id, ...p }));
  },
  history() { return state.data.history; },
  clearHistory() { state.data.history = []; state.data.progress = {}; backend.save(true); emit(); },

  /* Stüdyo taslakları (AI bağlanana kadar yalnızca kullanıcının yazdığı metin saklanır) */
  projects() { return state.data.projects || []; },
  saveProject(p) {
    if (!state.user) return null;
    const list = state.data.projects || [];
    const now = Date.now();
    const item = p.id ? { ...list.find((x) => x.id === p.id), ...p, updated: now } : { ...p, id: randomId(), created: now, updated: now, status: "taslak" };
    state.data.projects = [item, ...list.filter((x) => x.id !== item.id)];
    backend.save(true); emit();
    return item;
  },
  deleteProject(id) { state.data.projects = (state.data.projects || []).filter((x) => x.id !== id); backend.save(true); emit(); },

  /* Dikey dizi konumu */
  getSeriesPos(id) { return state.data.seriesPos?.[id] || null; },
  setSeriesPos(id, ep, scene) {
    if (!state.user) return;
    state.data.seriesPos = { ...(state.data.seriesPos || {}), [id]: { ep, scene, at: Date.now() } };
    backend.save();
  },
  /* Yorumlar (Firebase bağlanana kadar yalnızca kullanıcının kendi hesabında) */
  comments(key) { return state.data.comments?.[key] || []; },
  addComment(key, text) {
    if (!state.user) return null;
    const c = { id: randomId(), name: state.user.name, text: text.slice(0, 500), at: Date.now() };
    state.data.comments = { ...(state.data.comments || {}), [key]: [c, ...(state.data.comments?.[key] || [])] };
    backend.save(true);
    return c;
  },

  /* Listeler */
  has(list, id) { return state.data[list].includes(id); },
  toggle(list, id) {
    if (!state.user) return null;
    const arr = state.data[list];
    const on = !arr.includes(id);
    state.data[list] = on ? [id, ...arr] : arr.filter((x) => x !== id);
    backend.save(); emit();
    return on;
  }
};
