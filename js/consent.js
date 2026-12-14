// The cookie and data notice. Blistra keeps only what it needs in the browser
// (see the privacy notice, "Cookie e memoria del browser"), so there is nothing
// to switch off: the notice says plainly what is stored and asks for an OK.
// The explicit consent for health data is asked separately, when signing up.

import { prefs, savePrefs } from "./state.js";

const NOTICE = 2;   // raise when what is stored changes, so everyone sees the notice again

export function showNotice(force) {
  if (!force && prefs.notice === NOTICE) return;
  let el = document.getElementById("cookie-notice");
  if (el && el.dataset.lang === prefs.lang) { el.querySelector("button").focus(); return; }
  if (el) el.remove();   // the language changed: build it again in the new one
  const it = prefs.lang !== "en";
  el = document.createElement("section");
  el.id = "cookie-notice"; el.className = "cnotice"; el.dataset.lang = prefs.lang;
  el.setAttribute("role", "region"); el.setAttribute("aria-label", it ? "Cookie e dati" : "Cookies and data");
  const p = document.createElement("div");
  const h = document.createElement("h2"); h.textContent = it ? "Cookie e dati" : "Cookies and data";
  const tx = document.createElement("p");
  tx.textContent = it
    ? "Niente cookie di profilazione, pubblicità o statistiche. Blistra salva nel browser solo ciò che serve: preferenze, accesso e file per usarla senza rete. I dati sulla salute solo con il tuo consenso esplicito, quando crei l'account."
    : "No profiling, advertising or analytics cookies. Blistra keeps in your browser only what it needs: preferences, sign-in and files to work offline. Health data only with your explicit consent, when you create an account.";
  p.append(h, tx);
  const row = document.createElement("div"); row.className = "cn-row";
  const ok = document.createElement("button"); ok.className = "btn primary"; ok.textContent = it ? "Ho capito, accetto" : "Got it, I accept";
  const more = document.createElement("a"); more.className = "btn ghost"; more.href = "#privacy"; more.textContent = it ? "Leggi l'informativa" : "Read the privacy notice";
  row.append(ok, more);
  el.append(p, row);
  ok.addEventListener("click", () => {
    prefs.notice = NOTICE; prefs.noticeAt = new Date().toISOString(); savePrefs();
    el.classList.add("bye"); setTimeout(() => el.remove(), 350);
  });
  document.body.appendChild(el);
}

/** After a language switch, redraws the notice if it is still on screen. */
export function relangNotice() {
  const el = document.getElementById("cookie-notice");
  if (el && el.dataset.lang !== prefs.lang && !el.classList.contains("bye")) showNotice(true);
}
