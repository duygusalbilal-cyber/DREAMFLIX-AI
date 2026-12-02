import { store } from "../store.js";
import { esc, toast } from "../ui.js";
import { APP } from "../config.js";

export async function render(app, _p, query) {
  const ret = query.get("r") || "/";
  let mode = "login";

  const modeNote = store.mode === "firebase"
    ? `<div class="notice ok" style="margin-bottom:18px"><span class="dot"></span><div><b>Bulut hesabı aktif.</b> Geçmişin ve listelerin tüm cihazlarında senkronize olur.</div></div>`
    : `<div class="notice" style="margin-bottom:18px"><span class="dot"></span><div><b>Yerel mod.</b> Firebase henüz bağlanmadığı için hesap ve geçmiş yalnızca bu tarayıcıda saklanır. Firebase bağlandığında cihazlar arası senkron açılır.</div></div>`;

  const draw = () => {
    if (store.user) {
      const u = store.user;
      app.innerHTML = `<div class="auth-wrap"><div class="auth-card">
        <div class="me-head" style="margin-bottom:18px"><div class="me-avatar">${esc(u.name[0]?.toUpperCase() || "?")}</div><div><h1 style="font-size:22px">${esc(u.name)}</h1><p>${esc(u.email)}</p></div></div>
        ${modeNote}
        <a class="btn btn-glass block" href="#/alanim" style="margin-bottom:10px">Alanım</a>
        <button class="btn btn-ghost block" data-act="out">Çıkış yap</button>
        <p class="switch-line" style="font-size:12px">${esc(APP.version)}</p>
      </div></div>`;
      return;
    }
    const reg = mode === "register";
    app.innerHTML = `<div class="auth-wrap"><form class="auth-card" novalidate>
      <h1>${reg ? "Hesap oluştur" : "Tekrar hoş geldin"}</h1>
      <p class="slogan">${esc(APP.slogan)}</p>
      ${modeNote}
      ${reg ? `<div class="field"><label for="f-name">Ad</label><input class="input" id="f-name" name="name" autocomplete="name" required /></div>` : ""}
      <div class="field"><label for="f-email">E-posta</label><input class="input" id="f-email" name="email" type="email" autocomplete="email" inputmode="email" required /></div>
      <div class="field"><label for="f-pass">Şifre</label><input class="input" id="f-pass" name="pass" type="password" autocomplete="${reg ? "new-password" : "current-password"}" minlength="6" required /></div>
      <div class="form-error" role="alert"></div>
      <button class="btn btn-grad block" type="submit">${reg ? "Kayıt ol" : "Giriş yap"}</button>
      ${!reg && store.canResetPassword() ? `<button type="button" class="btn btn-ghost block" data-act="reset" style="margin-top:6px">Şifremi unuttum</button>` : ""}
      <p class="switch-line">${reg ? "Zaten hesabın var mı?" : "DREAMFLIX'te yeni misin?"} <button type="button" data-act="switch">${reg ? "Giriş yap" : "Hesap oluştur"}</button></p>
    </form></div>`;
  };
  draw();

  app.addEventListener("click", async (e) => {
    const a = e.target.closest("[data-act]")?.dataset.act;
    if (a === "switch") { mode = mode === "login" ? "register" : "login"; draw(); }
    if (a === "out") { await store.signOut(); toast("Çıkış yapıldı"); draw(); }
    if (a === "reset") {
      const email = app.querySelector("#f-email").value;
      try { await store.resetPassword(email); toast("Şifre sıfırlama e-postası gönderildi"); }
      catch (err) { app.querySelector(".form-error").textContent = err.message; }
    }
  });
  app.addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target;
    const btn = f.querySelector('[type="submit"]');
    const errEl = f.querySelector(".form-error");
    errEl.textContent = "";
    btn.disabled = true;
    try {
      if (mode === "register") await store.signUp(f.name?.value || "", f.email.value, f.pass.value);
      else await store.signIn(f.email.value, f.pass.value);
      toast(`Hoş geldin, ${store.user.name}`);
      location.hash = `#${ret}`;
    } catch (err) { errEl.textContent = err.message; btn.disabled = false; }
  });
}
