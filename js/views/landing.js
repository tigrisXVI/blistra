// The public project page: what Blistra is, why it exists, where it is going.
// Every text and colour here comes from site.js, so Studio can change it.

import { A, prefs, L } from "../state.js";
import { esc } from "../util.js";
import { current, site, mediaById } from "../site.js";
import { icon, brandMark, blisterFlat, userMenu } from "../ui.js";
import { CONTACT, VERSION } from "../config.js";

const FEATURE_ICONS = ["circle", "alarm", "box", "rx", "info", "lock", "shield", "calendar"];
const paras = s => String(s || "").split(/\n\s*\n/).map(p => p.trim()).filter(Boolean).map(p => "<p>" + esc(p) + "</p>").join("");

export function topbar(where) {
  const t = L(), signedIn = !!A.user;
  return '<header class="pub-top"><a class="brand" href="#about" aria-label="Blistra">' + brandMark(34) + "<b>Blistra</b></a>" +
    '<nav class="pub-nav" aria-label="' + esc(t.menu) + '">' +
    (where !== "about" ? '<a href="#about">' + esc(t.nav_project) + "</a>" : "") +
    (signedIn ? '<a class="btn sm primary hide-sm" href="#today">' + esc(t.open_app) + "</a>" : "") +
    langSwitch() + (where !== "login" || signedIn ? userMenu(t) : "") + "</nav></header>";
}

export function langSwitch() {
  return '<div class="lang" role="group" aria-label="Lingua / Language"><button data-lang="it" aria-pressed="' + (prefs.lang === "it") + '">IT</button><button data-lang="en" aria-pressed="' + (prefs.lang === "en") + '">EN</button></div>';
}

/** The visual on the right of the hero: 3D slot, uploaded image, or flat drawing. */
export function heroVisual(s, hintText) {
  const img = !s.look.hero3d && s.look.heroImage ? mediaById(s.look.heroImage) : null;
  if (img) return '<figure class="hero-img"><img src="' + img.src + '" alt="' + esc(img.alt) + '"></figure>';
  if (!s.look.hero3d) return '<div class="hero-flat">' + blisterFlat(s.look.pills) + "</div>";
  return '<div class="hero-stage"><div class="stage-slot" data-stage-slot role="img" aria-label="' + esc(prefs.lang === "it" ? "Blister di pastiglie in 3D" : "3D blister pack of pills") + '"></div>' +
    '<button class="pop-hint" data-pop-one>' + icon("meds", 18) + esc(hintText) + "</button></div>";
}

export function heroBlock(s, tx, { preview = false } = {}) {
  const t = L();
  const primary = A.user ? '<a class="btn big-cta" href="#today">' + esc(t.open_app) + "</a>" : '<a class="btn big-cta" href="#login">' + esc(tx.ctaApp) + "</a>";
  const demo = A.user ? "" : '<button class="btn ghost-light" data-demo>' + esc(tx.ctaDemo) + "</button>";
  return '<section class="hero' + (preview ? " preview" : "") + '">' + (preview || !s.look.hero3d ? "" : '<div class="field-slot" data-field-slot aria-hidden="true"></div>') + '<div class="hero-in">' +
    '<div class="hero-copy"><h1 class="display words" aria-label="' + esc(tx.heroTitle) + '">' + words(tx.heroTitle) + '</h1><p class="lead">' + esc(tx.heroLead) + "</p>" +
    '<div class="cta-row">' + (preview ? '<span class="btn big-cta">' + esc(tx.ctaApp) + '</span><span class="btn ghost-light">' + esc(tx.ctaDemo) + "</span>" : primary + demo) + "</div>" +
    (tx.trust && tx.trust.length ? '<ul class="trust">' + tx.trust.filter(Boolean).map((x, i) => "<li>" + icon(["check", "shield", "lock"][i % 3], 18) + esc(x) + "</li>").join("") + "</ul>" : "") + "</div>" +
    heroVisual(s, tx.heroHint) + "</div></section>";
}

export function viewLanding() {
  const s = current(), tx = s.texts[prefs.lang] || s.texts.it, sec = s.sections;
  const gallery = site.media.filter(m => m.inGallery);
  const banner = sec.banner && tx.bannerText ? '<div class="banner ' + (s.banner.tone === "warn" ? "warn" : "") + '" role="note">' + icon(s.banner.tone === "warn" ? "alarm" : "info", 20) + "<span>" + esc(tx.bannerText) + "</span></div>" : "";
  const it = prefs.lang === "it";

  return '<div class="pub">' + topbar("about") + banner + '<main id="main">' + heroBlock(s, tx) +

    marquee(tx) +

    '<section class="band-problem wrap-pub rv"><h2 class="h-sec">' + esc(tx.problemTitle) + '</h2><div class="prose scrub">' + scrubParas(tx.problemText) + "</div></section>" +

    (sec.how && tx.how.length ? howSection(tx, it) : "") +

    (sec.stats && tx.stats.length ? '<section class="wrap-pub stats" aria-label="' + (it ? "Alcuni numeri" : "Some figures") + '"><ul class="stat-list">' +
      tx.stats.map(x => '<li class="rv"><strong class="stat-n"' + countAttr(x.n) + ">" + esc(x.n) + "</strong><span>" + esc(x.t) + "</span></li>").join("") +
      '</ul><p class="source">' + esc(tx.statsSource) + "</p></section>" : "") +

    (sec.features && tx.features.length ? '<section class="wrap-pub"><h2 class="h-sec">' + esc(tx.featuresTitle) + '</h2><ul class="features bento">' +
      tx.features.map((f, i) => '<li class="rv"><span class="f-ico">' + icon(FEATURE_ICONS[i % FEATURE_ICONS.length], 26) + "</span><div><h3>" + esc(f.t) + "</h3><p>" + esc(f.d) + "</p></div></li>").join("") +
      "</ul></section>" : "") +

    (sec.spill ? spillSection(tx, it) : "") +

    (sec.gallery && gallery.length ? '<section class="wrap-pub"><h2 class="h-sec">' + esc(tx.galleryTitle) + "</h2>" + (tx.galleryText ? '<p class="lead-dark">' + esc(tx.galleryText) + "</p>" : "") +
      '<div class="gallery">' + gallery.map(m => '<figure><img src="' + m.src + '" alt="' + esc(m.alt) + '" loading="lazy" decoding="async"' + (m.w && m.h ? ' width="' + m.w + '" height="' + m.h + '"' : "") + ">" + (m.caption ? "<figcaption>" + esc(m.caption) + "</figcaption>" : "") + "</figure>").join("") + "</div></section>" : "") +

    (sec.roadmap && tx.road.length ? '<section class="wrap-pub"><h2 class="h-sec">' + esc(tx.roadTitle) + '</h2><ol class="road">' +
      tx.road.map((r, i) => '<li class="rv' + (r.done ? " done" : "") + '"><span class="road-n" aria-hidden="true">' + (r.done ? icon("check", 18) : i + 1) + "</span><div><h3>" + esc(r.t) + "</h3><p>" + esc(r.d) + "</p></div></li>").join("") +
      "</ol></section>" : "") +

    '<section class="wrap-pub limits"><h2 class="h-sec small">' + esc(tx.limitsTitle) + "</h2><p>" + esc(tx.limitsText) + "</p></section>" +
    "</main>" + footer(tx) + "</div>";
}

export function footer(tx) {
  const t = L(), s = current();
  tx = tx || s.texts[prefs.lang] || s.texts.it;
  return '<footer class="pub-foot"><div class="foot-giant" aria-hidden="true"><span>Blistra</span>' + fallingPills() + '<div class="text-slot" data-text-slot></div></div><div class="wrap-pub foot-in"><div class="foot-brand">' + brandMark(40) + "<div><b>Blistra</b><span>" + esc(prefs.lang === "it" ? "Versione " : "Version ") + VERSION + "</span></div></div>" +
    '<div><h2 class="foot-h">' + esc(tx.contactTitle) + '</h2><a href="mailto:' + CONTACT + '">' + CONTACT + "</a></div>" +
    '<nav class="foot-links" aria-label="Legal"><a href="#privacy">' + esc(t.privacy) + '</a><a href="#terms">' + esc(t.terms) + '</a><a href="https://github.com/tigrisXVI/blistra" target="_blank" rel="noopener noreferrer">' + esc(prefs.lang === "it" ? "Codice aperto su GitHub" : "Open source on GitHub") + '</a><a href="https://github.com/tigrisXVI/blistra/blob/main/SECURITY.md" target="_blank" rel="noopener noreferrer">' + esc(prefs.lang === "it" ? "Sicurezza" : "Security") + '</a><button class="linkish" data-cookie-notice>' + esc(prefs.lang === "it" ? "Cookie e dati" : "Cookies and data") + "</button></nav></div></footer>";
}

/** "68,1%" -> data-count="68.1" with its prefix/suffix, so the number can count up when it appears. */
function countAttr(n) {
  const m = /^(\D*)(\d+)(?:([.,])(\d+))?(.*)$/.exec(String(n || "").trim());
  if (!m) return "";
  return ' data-count="' + esc(m[2] + (m[4] ? "." + m[4] : "")) + '" data-sep="' + esc(m[3] || "") + '" data-dec="' + (m[4] ? m[4].length : 0) + '" data-pre="' + esc(m[1]) + '" data-suf="' + esc(m[5]) + '"';
}

/** How it works: three steps, and a phone where the family's day scrolls by. */
function howSection(tx, it) {
  const kinds = ["ok", "info", "warn", "ok"];
  const feed = (tx.feed || []).map((x, i) => '<li class="ph-note" style="--i:' + i + '"><span class="ph-dot ' + kinds[i % 4] + '" aria-hidden="true"></span><div><b>' + esc(x.t) + '</b><span class="num">' + esc(x.at) + " · " + esc(x.who) + "</span></div></li>").join("");
  return '<section class="wrap-pub how rv" aria-labelledby="how-h"><div class="how-in"><div><h2 class="h-sec" id="how-h">' + esc(tx.howTitle) + '</h2><ol class="steps">' +
    tx.how.map((x, i) => '<li><span class="step-n" aria-hidden="true">' + (i + 1) + "</span><div><h3>" + esc(x.t) + "</h3><p>" + esc(x.d) + "</p></div></li>").join("") + "</ol></div>" +
    '<figure class="phone"><div class="ph-screen"><p class="ph-head">' + brandMark(22) + "<b>" + esc(it ? "Famiglia Rossi" : "The Rossi family") + '</b><span class="ph-live">' + esc(it ? "in diretta" : "live") + '</span></p><ul class="ph-feed" aria-label="' + esc(it ? "Esempio: la giornata di una cerchia" : "Example: a day in a circle") + '">' + feed + "</ul></div></figure></div></section>";
}

/** The pill dispenser that works with Blistra: a scroll-driven 3D story when the
 *  device can play it (js/spillstory.js), otherwise a picture and the same steps. */
function spillSection(tx, it) {
  const steps = (tx.spillSteps || []).filter(x => x.t);
  return '<section class="spill" aria-labelledby="spill-h">' +
    (steps.length ? '<div class="story-track" data-story-track><div class="story-stick"><div class="story-3d" data-story-slot></div>' +
      '<div class="story-ui"><p class="kicker">' + esc(it ? "Il progetto hardware" : "The hardware project") + '</p>' +
      '<ol class="story-steps">' + steps.map((x, i) => '<li data-step="' + i + '"' + (i ? "" : ' class="on"') + "><h3>" + esc(x.t) + "</h3><p>" + esc(x.d) + "</p></li>").join("") + "</ol>" +
      '<p class="story-weight" aria-hidden="true"><span class="num">312 mg</span> ' + icon("check", 18) + esc(it ? "peso giusto" : "right weight") + "</p>" +
      '<div class="story-bar" aria-hidden="true"><i></i></div></div></div></div>' : "") +
    '<div class="wrap-pub spill-in rv"><figure class="spill-img"><img src="img/spill.webp" width="560" height="603" loading="lazy" decoding="async" alt="' + esc(it ? "Modello 3D della S-pill the tea: ruota delle pillole, vaschetta pesata e bicchierino estraibile" : "3D model of S-pill the tea: pill wheel, weighing tray and removable cup") + '"></figure>' +
    '<div class="spill-copy"><p class="kicker">' + esc(it ? "Il progetto hardware" : "The hardware project") + '</p><h2 class="h-sec" id="spill-h">' + esc(tx.spillTitle) + '</h2><p class="lead">' + esc(tx.spillLead) + "</p>" +
    '<ul class="spill-pts">' + (tx.spillPoints || []).filter(Boolean).map(x => "<li>" + icon("check", 20) + esc(x) + "</li>").join("") + "</ul>" +
    '<a class="btn big-cta" href="https://github.com/tigrisXVI/s-pill-the-tea" target="_blank" rel="noopener noreferrer">' + esc(tx.spillCta) + "</a></div></div></section>";
}

/** A headline split into words, so they can rise in one after the other. */
function words(text) {
  return String(text || "").split(/(\s+)/).map((w, i) => /^\s+$/.test(w) ? w : '<span class="w" aria-hidden="true" style="--w:' + (i >> 1) + '"><span>' + esc(w) + "</span></span>").join("");
}

/** A pill-shaped separator for the moving band. */
const PILL = '<svg class="mq-pill" viewBox="0 0 40 18" aria-hidden="true"><rect x="1" y="1" width="38" height="16" rx="8"/><path d="M20 1h11a8 8 0 0 1 0 16H20z"/></svg>';

/** Two bands of words that slide in opposite directions (faster while you scroll). */
function marquee(tx) {
  const words = [...(tx.trust || []), ...(tx.features || []).map(f => f.title || f.t)].filter(Boolean).slice(0, 8);
  if (!words.length) return "";
  const row = list => list.map(w => "<span>" + esc(w) + "</span>" + PILL).join("");
  const a = row(words), b = row(words.slice().reverse());
  return '<div class="marquee" aria-hidden="true"><div class="mq-row" data-mq="1"><div class="mq-track">' + a + a + a + '</div></div><div class="mq-row rev" data-mq="-1"><div class="mq-track">' + b + b + b + "</div></div></div>";
}

/** Paragraphs whose words light up one by one as the section scrolls by. */
function scrubParas(text) {
  return String(text || "").split(/\n\s*\n/).filter(x => x.trim()).map(p =>
    "<p>" + p.trim().split(/\s+/).map(w => '<span class="sw">' + esc(w) + "</span>").join(" ") + "</p>").join("");
}

/** Pills raining behind the big name at the bottom of the page. */
function fallingPills() {
  let h = "";
  for (let i = 0; i < 14; i++) h += '<i class="fp fp' + (i % 4) + '" style="--x:' + ((i * 37) % 100) + "%;--d:" + (6 + (i * 7) % 5) + "s;--l:" + ((i * 13) % 9) * -0.7 + 's"></i>';
  return h;
}
