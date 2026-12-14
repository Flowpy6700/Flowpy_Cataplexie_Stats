/* ---------- Langue : ?lang=en|fr (retenu ensuite), sinon la langue du navigateur ---------- */
const LANG = (() => {
  const q = new URLSearchParams(location.search).get("lang");
  if (q === "fr" || q === "en") { try { localStorage.setItem("lang", q); } catch {} return q; }
  try { const s = localStorage.getItem("lang"); if (s === "fr" || s === "en") return s; } catch {}
  return /^fr\b/i.test(navigator.language || "fr") ? "fr" : "en";
})();
const EN = LANG === "en";
const L = (fr, en) => (EN ? en : fr);
const LOCALE = EN ? "en-US" : "fr-FR";
document.documentElement.lang = LANG;
if (EN) document.querySelectorAll("[data-en]").forEach((el) => { el.textContent = el.dataset.en; });
if (EN) document.querySelectorAll("[data-en-ph]").forEach((el) => { el.placeholder = el.dataset.enPh; });
document.getElementById(EN ? "langEn" : "langFr")?.setAttribute("aria-current", "true");

// Tags du sélecteur de l'admin traduits automatiquement ; un tag inconnu reste tel quel
const TAG_EN = {
  "gaming": "Gaming", "horreur": "Horror", "divertissement": "Entertainment", "humour": "Comedy", "streaming": "Streaming",
  "jeux vidéo": "Video games", "vidéos courtes": "Short-form video", "communauté": "Community", "pop culture": "Pop culture",
  "collaborations": "Collaborations", "tech": "Tech", "lifestyle": "Lifestyle", "anime & manga": "Anime & manga", "musique": "Music",
  "éducation": "Education", "jeux d'horreur": "Horror games", "jeux indé": "Indie games", "shorts gaming": "Gaming Shorts",
  "coop entre potes": "Co-op with friends", "jumpscares & réactions": "Jumpscares & reactions", "séries let's play": "Let's play series",
  "jeux narratifs": "Story-driven games", "collectif afk tv": "AFK TV collective", "découvertes steam": "Steam discoveries",
  "let's play commenté": "Commentary let's plays", "live twitch": "Twitch live", "communauté discord": "Discord community",
  "simulateurs absurdes": "Absurd simulators", "soulslike": "Soulslike", "backrooms & liminal": "Backrooms & liminal",
  "créateur francophone": "French-speaking creator", "hauts-de-france": "Northern France", "invités & collabs": "Guests & collabs",
  "montage dynamique": "Dynamic editing",
};
const tagText = (t) => (EN && TAG_EN[String(t).trim().toLowerCase()]) || t;

const PF = {
  youtube:   { label: "YouTube",   unit: L("abonnés", "subscribers") },
  twitch:    { label: "Twitch",    unit: "followers" },
  tiktok:    { label: "TikTok",    unit: L("abonnés", "followers") },
  instagram: { label: "Instagram", unit: L("abonnés", "followers") },
  discord:   { label: "Discord",   unit: L("membres", "members") },
};
const ORDER = Object.keys(PF);
const RANGES = EN
  ? [["7d", "7d"], ["30d", "30d"], ["90d", "90d"], ["1y", "1y"], ["all", "All"]]
  : [["7d", "7 j"], ["30d", "30 j"], ["90d", "90 j"], ["1y", "1 an"], ["all", "Tout"]];
const RANGE_TEXT = EN
  ? { "7d": "over 7 days", "30d": "over 30 days", "90d": "over 90 days", "1y": "over 1 year", all: "since the start" }
  : { "7d": "sur 7 jours", "30d": "sur 30 jours", "90d": "sur 90 jours", "1y": "sur 1 an", all: "depuis le début" };
// « sur 30 jours », ou « depuis le 4 nov. » quand les données commencent après le début de la période
const sinceText = (ts) => L(`depuis le ${new Date(ts * 1000).toLocaleDateString(LOCALE, { day: "numeric", month: "short", year: "numeric" })}`, `since ${new Date(ts * 1000).toLocaleDateString(LOCALE, { day: "numeric", month: "short", year: "numeric" })}`);
const growthText = (g) => (g?.partial ? sinceText(g.since) : RANGE_TEXT[state.range]);
const aggText = (x) => (x?.since ? sinceText(x.since) : RANGE_TEXT[state.range]);
// « +1 abonné », « +2 abonnés »
const unitFor = (unit, n) => (Math.abs(n) === 1 ? unit.replace(/s$/, "") : unit);
const PERIOD_TEXT = EN
  ? { "7d": "last 7 days", "30d": "last 30 days", "90d": "last 90 days", "1y": "last 12 months", all: "full history" }
  : { "7d": "7 derniers jours", "30d": "30 derniers jours", "90d": "90 derniers jours", "1y": "12 derniers mois", all: "tout l'historique" };

// L'adresse …/#discord ouvre directement la page Discord
const state = { range: "30d", sel: PF[location.hash.slice(1)] ? location.hash.slice(1) : null, data: null, live: null, chart: null, profile: null, top: { s: true } }; // les Shorts s'ouvrent sur « Top »

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const compact = new Intl.NumberFormat(LOCALE, { notation: "compact", maximumFractionDigits: 1 });
const full = new Intl.NumberFormat(LOCALE);
const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const svg = (d) => (d ? `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>` : "");
const icon = (key) => svg(ICONS[key]);
const ui = (key) => svg(UI[key]);
// Chiffre exact sous 10 000 (1 260), abrégé au-delà (12,5 k)
const num = (v) => (v == null || !Number.isFinite(v) ? "—" : Math.abs(v) < 10000 ? full.format(Math.round(v)) : compact.format(v));
const pctText = (v) => (EN ? `${v.toFixed(1)}%` : `${v.toFixed(1).replace(".", ",")} %`);
const signed = (v, f = full.format) => `${v >= 0 ? "+" : "−"}${f(Math.abs(v))}`;
const platformOf = (text) => {
  const t = String(text).toLowerCase();
  if (/\b(x|twitter)\b/.test(t)) return "x";
  if (/\b(site|website|web)\b/.test(t)) return "web";
  return [...ORDER, "threads"].find((k) => t.includes(k)) || null;
};
const dateFR = (ts, o) => new Date(ts * 1000).toLocaleString(LOCALE, o);

/* ---------- Profil (texte modifiable dans profile.json) ---------- */
async function loadProfile() {
  // /api/profile inclut les modifications faites dans l'admin ; profile.json sert de secours
  let res = await fetch("/api/profile", { cache: "no-cache" }).catch(() => null);
  if (!res?.ok) res = await fetch("profile.json", { cache: "no-cache" });
  const p = await res.json();
  state.profile = p;
  for (const [k, v] of Object.entries(p.theme || {})) document.documentElement.style.setProperty(`--${k}`, v);
  document.title = `${p.name} · Media Kit`;
  $("initials").textContent = p.name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  if (p.photo) $("initials").innerHTML = `<img src="${esc(p.photo)}" alt="">`;
  if (p.cover) $("cover").style.backgroundImage = `url("${encodeURI(p.cover)}")`;
  $("name").textContent = p.name;
  $("loc").hidden = !p.location;
  $("loc").innerHTML = `${ui("pin")}<span>${esc(p.location)}</span>`;
  $("tags").innerHTML = p.tags.map((t) => `<span class="chip">${esc(tagText(t))}</span>`).join("");

  $("emailLine").innerHTML = p.email ? `<a class="pill mailbtn" href="mailto:${esc(p.email)}">${ui("mail") || ""}<span>${L("Partenariats : ", "Partnerships: ")}<b>${esc(p.email)}</b></span></a>` : "";
  $("bio").innerHTML = bioParagraphs((EN && p.bio_en) || p.bio).map((t) => `<p>${esc(t)}</p>`).join("");
  // 3e valeur facultative : une image à la place de l’icône (ex. le logo AFK TV)
  $("socials").innerHTML = (p.socials || []).map(([l, u, img]) =>
    `<a href="${esc(u)}" target="_blank" rel="noopener" class="brand-${platformOf(l) || "autre"}">${img ? `<img class="ico logo" src="${esc(img)}" alt="">` : icon(platformOf(l))}${esc(l)}</a>`).join("");

  const a = p.audience;
  $("audSec").hidden = !a;
  if (a) {
    const gColors = ["var(--accent)", "var(--ink)", "var(--muted)"];
    const AUD_EN = { hommes: "Men", femmes: "Women", autres: "Other" };
    const audLabel = (k) => (EN ? AUD_EN[String(k).toLowerCase()] || String(k).replace(/ ans$/, "") : k);
    const audPct = (v) => (Number.isInteger(v) ? (EN ? `${v}%` : `${v} %`) : pctText(v));
    const g = Object.entries(a.gender);
    $("gender").innerHTML = g.map(([, v], i) => `<i style="width:${v}%;background:${gColors[i]}"></i>`).join("");
    $("genderLegend").innerHTML = g.map(([k, v], i) => `<span><span class="dot" style="background:${gColors[i]}"></span>${esc(audLabel(k))} <b>${audPct(v)}</b></span>`).join("");
    const bars = (rows) => {
      const m = Math.max(...rows.map((r) => r[1]));
      return rows.map(([k, v]) => `<div class="bar"><span>${esc(audLabel(k))}</span><b>${audPct(v)}</b><span class="t"><i style="width:${(v / m) * 100}%"></i></span></div>`).join("");
    };
    $("ages").innerHTML = bars(a.ages);
    $("countriesTile").hidden = !a.countries?.length;
    if (a.countries?.length) $("countries").innerHTML = bars(a.countries);
    $("audNote").textContent = (EN && a.note_en) || a.note || "";
    $("audSource").textContent = a.source ? `Source${EN ? ":" : " :"} ${a.source}` : "";
  }

  // Studios partenaires : { name, game, logo, url } (l'ancien format [nom, logo] reste accepté)
  const brands = (p.brands || []).map((b) => (Array.isArray(b) ? { name: b[0], logo: b[1] } : b)).filter((b) => b?.name);
  $("brandsSec").hidden = !brands.length;
  $("brands").innerHTML = brands.map((b) => {
    const inner = `<span class="logo">${b.logo ? `<img src="${esc(b.logo)}" alt="${esc((EN ? "Logo of " : "Logo de ") + b.name)}" loading="lazy">` : esc(b.name[0])}</span>` +
      `<span class="bname">${esc(b.name)}</span>${b.game ? `<span class="bgame">${esc(b.game)}</span>` : ""}`;
    return b.url ? `<a class="brand" href="${esc(b.url)}" target="_blank" rel="noopener">${inner}</a>` : `<div class="brand">${inner}</div>`;
  }).join("");

  const offers = (EN && p.offers_en?.length) ? p.offers_en : p.offers;
  $("offers").innerHTML = offers.map(([t, pr, d]) =>
    `<div class="tile offer ${offers.length % 2 ? "" : "span3"}"><div class="tl">${icon(platformOf(t)) || ui("star")}${esc(t)}</div><div class="price">${esc(pr)}</div><p>${esc(d)}</p></div>`).join("");
  $("offersNote").textContent = (EN && p.offers_note_en) || p.offers_note || "";
  const needs = (EN && p.needs_en?.length) ? p.needs_en : p.needs || [];
  $("needsTile").hidden = !needs.length;
  $("needs").innerHTML = needs.map((n) => `<li>${esc(n)}</li>`).join("");
  renderHighlights();
  $("email").textContent = p.email;
  $("mailto").href = `mailto:${p.email}`;
  $("foot").textContent = `${p.name} · Media kit · ${L("statistiques en direct", "live statistics")}`;
  if (state.data) renderStats();
}

// 3 cases par ligne ; s'il en reste 1 elle prend toute la ligne, s'il en reste 2 elles se partagent la ligne
function layout(items) {
  const n = items.length;
  return items.map((it, i) => {
    let span = "";
    if (n % 3 === 1 && i === n - 1) span = " span6";
    if (n % 3 === 2 && i >= n - 2) span = " span3";
    const odd = n % 2 === 1 && i === n - 1 ? " last-odd" : "";
    return `<div class="tile ${it.cls || ""}${span}${odd}">${it.html}</div>`;
  }).join("");
}

/* Bio en deux paragraphes courts : un saut de ligne vide dans le texte les sépare ; sinon on coupe à la fin de phrase la plus proche du milieu */
function bioParagraphs(text) {
  const t = String(text || "").trim();
  const paras = t.split("\n").map((s) => s.trim()).filter(Boolean);
  if (paras.length > 1) return paras;
  const sentences = t.match(/[^.!?]+[.!?]+\s*/g) || [t];
  if (sentences.length < 4) return [t];
  let acc = 0, best = 1, gap = Infinity;
  sentences.forEach((s, i) => { acc += s.length; if (i < sentences.length - 1 && Math.abs(acc - t.length / 2) < gap) { gap = Math.abs(acc - t.length / 2); best = i + 1; } });
  return [sentences.slice(0, best).join("").trim(), sentences.slice(best).join("").trim()];
}

/* ---------- Temps forts : chiffres choisis dans profile.json + meilleur Short (automatique) ---------- */
function renderHighlights() {
  const p = state.profile;
  if (!p) return;
  const items = ((EN && p.highlights_en?.length) ? p.highlights_en : p.highlights || []).map(([v, l]) => [v, l]);
  const bestShort = state.data?.platforms?.youtube?.top?.shorts?.[0];
  if (bestShort?.views) items.push([num(bestShort.views), L(`vues sur « ${bestShort.title.replace(/\s*\p{Extended_Pictographic}.*$/u, "").trim()} », son meilleur Short`, `views on "${bestShort.title.replace(/\s*\p{Extended_Pictographic}.*$/u, "").trim()}", his best Short`)]);
  $("highlights").hidden = !items.length;
  $("highlights").innerHTML = items.slice(0, 4).map(([v, l]) => `<div class="hl"><b>${esc(v)}</b><span>${esc(l)}</span></div>`).join("");
}

/* ---------- Stats en direct ---------- */
async function loadStats() {
  try {
    const res = await fetch(`/api/stats?range=${state.range}`);
    if (!res.ok) throw new Error();
    state.data = await res.json();
    renderStats();
  } catch {
    $("status").textContent = L("Impossible de charger les statistiques pour le moment.", "Statistics can't be loaded right now.");
  }
}

async function loadLive() {
  try {
    const l = await (await fetch("/api/live")).json();
    state.live = l.enabled ? l : null;
    if (state.sel === "twitch" && state.data) renderDetail();
  } catch { /* le live est un bonus, on ignore les erreurs */ }
}

function available() {
  const P = state.data?.platforms || {};
  return ORDER.filter((p) => P[p] && (P[p].metrics.followers != null || P[p].series.followers));
}
const linkOf = (p) => state.profile?.links?.[p] || state.data?.platforms?.[p]?.info.url || "";

// Plateforme pas encore connectée à son API : on affiche les chiffres saisis à la main (profil → "manual")
function mergeManual() {
  const P = state.data.platforms, man = state.profile?.manual || {};
  for (const k of ORDER) {
    const m = man[k];
    if (!m || m.followers == null) continue;
    const api = P[k];
    if (api && (api.metrics.followers != null || api.series.followers)) continue; // l'API a la priorité
    P[k] = { ok: true, manual: man.date || true, ts: null, info: { handle: state.profile.handle || "" }, metrics: { ...m }, series: {}, agg: {} };
  }
}

// Pays des spectateurs : mesurés par YouTube Analytics, sauf si une liste est saisie à la main dans le profil
function renderGeo() {
  const geo = state.data?.platforms?.youtube?.geo, a = state.profile?.audience;
  if (!geo?.length || !a || a.countries?.length) return;
  let names = null;
  try { names = new Intl.DisplayNames([LOCALE], { type: "region" }); } catch {}
  const m = Math.max(...geo.map((r) => r[1]));
  $("countries").innerHTML = geo.map(([c, v]) => {
    let label = c;
    try { label = names?.of(c) || c; } catch {}
    return `<div class="bar"><span>${esc(label)}</span><b>${pctText(v)}</b><span class="t"><i style="width:${(v / m) * 100}%"></i></span></div>`;
  }).join("");
  $("countriesTile").hidden = false;
}

function renderStats() {
  mergeManual();
  renderGeo();
  const P = state.data.platforms;
  const list = available();

  const total = list.reduce((s, p) => s + (P[p].metrics.followers || 0), 0);
  $("total").textContent = list.length ? num(total) : "—";
  $("counts").innerHTML = list
    .slice().sort((a, b) => (P[b].metrics.followers || 0) - (P[a].metrics.followers || 0))
    .map((p) => {
      const link = linkOf(p);
      const inner = `${icon(p)}${num(P[p].metrics.followers)}`;
      return link ? `<a href="${esc(link)}" target="_blank" rel="noopener" title="${PF[p].label}">${inner}</a>` : `<a title="${PF[p].label}">${inner}</a>`;
    }).join("");

  const wanted = location.hash.slice(1);
  if (list.includes(wanted) && !state.picked) state.sel = wanted; // lien direct …/#tiktok
  if (!list.includes(state.sel)) state.sel = list.slice().sort((a, b) => (P[b].metrics.followers || 0) - (P[a].metrics.followers || 0))[0] || null;
  const last = Math.max(0, ...list.map((p) => P[p].ts || 0));
  renderHighlights();
  $("status").textContent = last ? L(`Chiffres mis à jour automatiquement, dernier relevé le ${dateFR(last, { dateStyle: "long" })}.`, `Figures update automatically, last checked ${dateFR(last, { dateStyle: "long" })}.`) : "";
  renderDetail();
}

/* ---------- Page de chaque plateforme ---------- */
const tile = (icn, label, value, { sub = "", delta = null, meter = null, extra = "" } = {}) => ({ icn, label, value, sub, delta, meter, extra });

function groupsFor(p, d) {
  const m = d.metrics, a = d.agg || {}, g = d.growth, r = growthText(g);
  // Chaque tuile a une ligne d'explication pour un lecteur qui ne connaît pas la plateforme
  const followers = tile("people", PF[p].unit, num(m.followers), {
    delta: g?.pct != null && g.abs !== 0 ? `${g.abs > 0 ? "+" : "−"}${pctText(Math.abs(g.pct))} ${r}` : null,
    sub: L(`personnes abonnées au compte ${PF[p].label}`, `people following the ${PF[p].label} account`),
  });
  const gained = tile("trend", L("Nouveaux " + PF[p].unit, "New " + PF[p].unit), g ? signed(g.abs) : "—", { sub: L(`gagnés ${r}, départs déduits`, `gained ${r}, minus those who left`) });
  const per = (total, count) => (total != null && count ? total / count : null);

  const SUMMARY = L("Résumé", "Overview");
  const recent = (m.avg_views != null) && [
    tile("eye", L("Vues moyennes", "Average views"), num(m.avg_views), { sub: L("par vidéo, sur ses 10 dernières vidéos", "per video, over the last 10 videos") }),
    ...(m.avg_likes != null ? [tile("heart", L("J'aime moyens", "Average likes"), num(m.avg_likes), { sub: L("par vidéo, sur ses 10 dernières vidéos", "per video, over the last 10 videos") })] : []),
    ...(m.engagement != null ? [tile("smile", L("Taux d'engagement", "Engagement rate"), pctText(m.engagement), { sub: L("part des spectateurs qui aiment ou commentent", "share of viewers who like or comment") })] : []),
  ];
  // YouTube : les records de la chaîne plutôt que des moyennes sur 10 vidéos (trop variables)
  const tv = d.top?.videos?.[0], ts = d.top?.shorts?.[0];
  const records = [
    ...(tv ? [tile("star", L("Meilleure vidéo", "Best video"), num(tv.views), { sub: L(`vues sur « ${tv.title} »`, `views on "${tv.title}"`) })] : []),
    ...(ts ? [tile("star", L("Meilleur Short", "Best Short"), num(ts.views), { sub: L(`vues sur « ${ts.title} »`, `views on "${ts.title}"`) })] : []),
    ...(m.engagement != null ? [tile("smile", L("Taux d'engagement", "Engagement rate"), pctText(m.engagement), { sub: L("part des spectateurs qui aiment ou commentent ses vidéos récentes", "share of viewers who like or comment on recent videos") })] : []),
  ];
  if (p === "youtube") return [
    [SUMMARY, [
      followers, gained,
      tile("eye", L("Vues totales", "Total views"), num(m.views), { sub: L("toutes ses vidéos et Shorts, depuis la création", "all videos and Shorts, all time") }),
      tile("play", L("Vidéos", "Videos"), num(m.videos), { sub: L("vidéos et Shorts publiés sur la chaîne", "videos and Shorts published") }),
      tile("eye", L("Vues par vidéo", "Views per video"), num(per(m.views, m.videos)), { sub: L("vues totales divisées par le nombre de vidéos", "total views divided by number of videos") }),
    ]],
    ...(records.length ? [[L("Records", "Best performances"), records]] : recent ? [[L("Vidéos récentes", "Recent videos"), recent]] : []),
  ];
  if (p === "twitch") {
    const l = state.live;
    return [
      [SUMMARY, [followers, gained]],
      ["Live", [
        tile("play", L("Statut", "Status"), l?.live ? L("En live", "Live now") : L("Hors ligne", "Offline"), { extra: l?.live && l.title ? `<div class="sub">${esc(l.title)}${l.game ? " · " + esc(l.game) : ""}</div>` : `<div class="sub">${esc(L("s'il est en direct en ce moment", "whether he is streaming right now"))}</div>` }),
        tile("people", L("Spectateurs actuels", "Current viewers"), l?.live ? num(l.viewers) : "0", { sub: L("personnes qui regardent le live en ce moment", "people watching the stream right now") }),
        tile("people", L("Pic de spectateurs", "Peak viewers"), num(a.viewers?.max), { sub: L(`le plus de spectateurs en même temps, ${aggText(a.viewers)}`, `most viewers at once, ${aggText(a.viewers)}`) }),
      ]],
      ...(m.avg_views != null ? [[L("Rediffusions", "Past broadcasts"), [tile("eye", L("Vues moyennes", "Average views"), num(m.avg_views), { sub: L(`vues par rediffusion, sur ses ${d.posts?.length || 10} derniers lives`, `views per replay, last ${d.posts?.length || 10} streams`) })]]] : []),
    ];
  }
  if (p === "tiktok") return [
    [SUMMARY, [
      followers, gained,
      tile("heart", L("J'aime", "Likes"), num(m.likes), { sub: L("j'aime reçus sur toutes ses vidéos", "likes received across all videos") }),
      tile("play", L("Vidéos", "Videos"), num(m.videos), { sub: L("vidéos publiées sur le compte", "videos published") }),
      tile("heart", L("J'aime par vidéo", "Likes per video"), num(per(m.likes, m.videos)), { sub: L("j'aime totaux divisés par le nombre de vidéos", "total likes divided by number of videos") }),
    ]],
    ...(recent ? [[L("Vidéos récentes", "Recent videos"), recent]] : []),
  ];
  if (p === "instagram") return [
    [SUMMARY, [followers, gained, tile("play", L("Publications", "Posts"), num(m.posts), { sub: L("posts et Reels publiés sur le compte", "posts and Reels published") })]],
    ...(m.avg_likes != null ? [[L("Publications récentes", "Recent posts"), [
      tile("heart", L("J'aime moyens", "Average likes"), num(m.avg_likes), { sub: L("par publication, sur ses 10 derniers posts et 10 derniers Reels", "per post, over the last 10 posts and 10 Reels") }),
      ...(m.avg_comments != null ? [tile("chat", L("Commentaires moyens", "Average comments"), num(m.avg_comments), { sub: L("par publication récente", "per recent post") })] : []),
      ...(m.engagement != null ? [tile("smile", L("Taux d'engagement", "Engagement rate"), pctText(m.engagement), { sub: L("part des abonnés qui aiment ou commentent", "share of followers who like or comment") })] : []),
    ]]] : []),
  ];
  if (p === "discord") {
    const presence = m.followers ? (m.online / m.followers) * 100 : null;
    const created = d.info.created;
    // Messages : historique jour par jour (exact sur chaque période). « Tout » garde le compteur du bot s'il est plus haut
    // (il compte aussi les messages supprimés depuis), pour que « Tout » ne soit jamais sous « 1 an ».
    const all = state.range === "all";
    const pm = d.period?.messages;
    const msgValue = pm != null ? (all ? Math.max(pm, m.messages ?? 0) : pm) : all ? m.messages : null;
    const msgSub = pm != null || all
      ? L(`messages écrits par les membres ${RANGE_TEXT[state.range]}`, `messages written by members ${RANGE_TEXT[state.range]}`)
      : L("calcul de l'historique en cours, revenez dans quelques minutes", "history is being computed, check back in a few minutes");
    // Vocal : le bot ne garde pas de date, seulement un total. Sur une période, c'est l'écart entre les relevés du site
    // (dernier − premier), d'où « depuis le … » tant que les relevés ne couvrent pas toute la période.
    const va = a.voice_hours;
    const voiceValue = all ? m.voice_hours : va ? va.max - va.min : null;
    const voiceSub = all
      ? L("temps passé par les membres à discuter en vocal, depuis le début", "time members spent talking in voice channels, since the start")
      : L(`temps passé par les membres à discuter en vocal, ${aggText(va)}`, `time members spent talking in voice channels, ${aggText(va)}`);
    return [
      [SUMMARY, [
        { ...followers, sub: L("personnes inscrites sur le serveur Discord AFK TV", "people who joined the AFK TV Discord server") },
        tile("smile", L("En ligne", "Online"), num(m.online), { sub: L("membres connectés à Discord en ce moment", "members connected to Discord right now") }),
        tile("smile", L("Taux de présence", "Presence rate"), presence == null ? "—" : pctText(presence), { meter: presence, sub: L("part des membres connectés en ce moment", "share of members online right now") }),
      ]],
      [L("Activité", "Activity"), [
        ...(m.messages != null ? [tile("chat", L("Messages envoyés", "Messages sent"), num(msgValue), { sub: msgSub })] : []),
        ...(m.voice_hours != null ? [tile("mic", L("Heures en vocal", "Hours in voice chat"), num(voiceValue), { sub: voiceSub })] : []),
        ...(m.active_30d != null ? [tile("people", L("Membres actifs", "Active members"), num(m.active_30d), { sub: L("membres qui ont écrit ou parlé ces 30 derniers jours", "members who wrote or talked in the last 30 days") })] : []),
        tile("trend", L("Pic de connectés", "Peak online"), num(a.online?.max), { sub: L(`le plus de membres connectés en même temps, ${aggText(a.online)}`, `most members online at once, ${aggText(a.online)}`) }),
        tile("people", L("Connectés en moyenne", "Average online"), num(a.online?.avg), { sub: L(`membres connectés à un instant donné, en moyenne ${aggText(a.online)}`, `members online at any given time, on average ${aggText(a.online)}`) }),
        gained,
      ]],
      [L("Soutien", "Support"), [
        tile("star", "Boosts", num(m.boosts), { sub: L(`abonnements payés par des membres pour soutenir le serveur (niveau ${d.info.boost_tier ?? 0})`, `paid subscriptions members use to support the server (level ${d.info.boost_tier ?? 0})`) }),
        tile("clock", L("Créé le", "Created"), created ? dateFR(created, { day: "numeric", month: "short", year: "numeric" }) : "—", { sub: L("date d'ouverture du serveur", "date the server opened") }),
      ]],
    ];
  }
  return [[SUMMARY, [followers]]];
}

function tileHTML(t) {
  return `<div class="tl">${ui(t.icn)}${esc(t.label)}</div>${ui("check").replace('class="ico"', 'class="ico chk"')}
    <div class="big">${esc(t.value)}${t.delta ? `<small class="${t.delta.startsWith("+") ? "" : "down"}">${esc(t.delta)}</small>` : ""}</div>
    ${t.sub ? `<div class="sub">${esc(t.sub)}</div>` : ""}${t.extra}
    ${t.meter != null ? `<div class="meter"><i style="width:${Math.min(100, t.meter)}%"></i></div>` : ""}`;
}

function renderDetail() {
  const P = state.data?.platforms || {};
  const list = available();
  const p = state.sel;
  $("detail").hidden = !p;
  if (!p) return;
  const d = P[p], def = PF[p];
  const handleOf = (k) => (k === "discord" ? P[k].info.name : (P[k].info.handle || "").replace(/^@/, "")) || PF[k].label;
  // Les onglets portent le nom de la plateforme (l'identifiant reste en infobulle et sous le titre du panneau)
  const tabLabel = (k) => (k === "discord" && P[k].info.name ? `Discord ${P[k].info.name}` : PF[k].label);

  $("pftabs").innerHTML = list.map((k) =>
    `<button type="button" role="tab" data-p="${k}" aria-selected="${k === p}" aria-controls="panel" title="${esc(handleOf(k))}">${icon(k)}${esc(tabLabel(k))}</button>`).join("");
  document.querySelectorAll("#pftabs button").forEach((b) =>
    b.addEventListener("click", () => { state.sel = b.dataset.p; state.picked = true; history.replaceState(null, "", `#${state.sel}`); renderDetail(); })
  );

  $("pName").textContent = def.label;
  $("pHandle").textContent = p === "discord" ? d.info.name || "" : d.info.handle || "";
  const manualDate = typeof d.manual === "string" ? new Date(d.manual).toLocaleDateString(LOCALE, { day: "numeric", month: "short" }) : "";
  const shortDate = d.ts ? dateFR(d.ts, { day: "numeric", month: "short" }) : "";
  $("pSync").innerHTML = d.manual
    ? L(`Chiffres déclarés${manualDate ? ` le ${esc(manualDate)}` : ""}`, `Self-reported figures${manualDate ? ` (${esc(manualDate)})` : ""}`)
    : d.ts
      ? `${ui("check")}${L(`Chiffres ${def.label} officiels, au ${esc(shortDate)}`, `Official ${def.label} figures, as of ${esc(shortDate)}`)}`
      : L(`En attente de ${def.label}`, `Waiting for ${def.label}`);
  $("pPeriod").textContent = d.manual ? "" : L(`Sur les ${PERIOD_TEXT[state.range]}`, `Over the ${PERIOD_TEXT[state.range]}`);

  // Bandeau vert quand ça progresse (uniquement des faits mesurés)
  const g = d.growth;
  $("pBanner").hidden = !(g && g.abs > 0);
  if (g && g.abs > 0) {
    $("pBanner").innerHTML = `${ui("check")}<div><b>${signed(g.abs)} ${unitFor(def.unit, g.abs)}</b>${g.pct != null ? ` (+${pctText(g.pct)})` : ""} ${growthText(g)}</div>`;
  }

  // Chiffres manuels : pas de coche « vérifié » et pas de cases vides (pas d'historique)
  $("pGroups").innerHTML = groupsFor(p, d)
    .map(([title, tiles]) => [title, d.manual ? tiles.filter((t) => t.value !== "—") : tiles])
    .filter(([, tiles]) => tiles.length)
    .map(([title, tiles]) => `<h3 class="sh">${title}</h3><div class="grid">${layout(tiles.map((t) => ({
      html: d.manual ? tileHTML(t).replace(/<svg class="ico chk"[\s\S]*?<\/svg>/, "") : tileHTML(t),
    })))}</div>`).join("");

  const posts = (d.posts || []).filter((x) => x.thumb);
  // Dernières publications : vignettes défilantes avec vues, j'aime, commentaires (YouTube : vidéos et Shorts séparés)
  const card = (x) => {
    const pill = (icn, v) => (v == null ? "" : `<span class="pill-stat">${ui(icn)}${num(v)}</span>`);
    const tt = String(x.url || "").includes("tiktok.com") && /^[0-9]+$/.test(String(x.id || "")) ? x.id : null;
    const yt = x.short ? (String(x.url).match(/\/shorts\/([\w-]{11})/) || [])[1] : null;
    return `<a class="post${x.vertical ? " tall" : x.photo ? " photo" : ""}"${yt ? ` data-yt="${yt}"` : ""}${x.video ? ` data-vid="${esc(x.video)}"` : ""}${tt ? ` data-tt="${esc(tt)}"` : ""} href="${esc(x.url)}" target="_blank" rel="noopener" title="${esc(x.title)}" style="background-image:${[x.thumb, x.thumb2].filter(Boolean).map((u) => `url('${esc(encodeURI(u).replace(/'/g, "%27"))}')`).join(",")}">
      ${x.reel ? '<span class="tag-reel">Reel</span>' : ""}${x.photo ? "" : `<span class="play">${ui("play")}</span>`}
      <span class="stats">${pill("eye", x.views)}${pill("heart", x.likes)}${pill("chat", x.comments)}</span></a>`;
  };
  const CHEV = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  // Une ligne = un titre + (si un classement existe) un sélecteur « Récentes / Top »
  const row = (id, title, list, topTitle, topList) => {
    if (!list.length && !topList?.length) return "";
    const showTop = topList?.length && state.top[id];
    const seg = topList?.length
      ? `<div class="seg" role="group" aria-label="${esc(title)}">${[["0", L("Récentes", "Recent")], ["1", "Top"]].map(([v, l]) =>
          `<button type="button" data-row="${id}" data-top="${v}" aria-pressed="${String(!!showTop === (v === "1"))}">${l}</button>`).join("")}</div>`
      : "";
    return `<div class="charthead"><h3>${showTop ? topTitle : title}</h3>${seg}</div><div class="rail"><button type="button" class="arrow prev" aria-label="${L("Précédents", "Previous")}" hidden>${CHEV}</button><div class="posts">${(showTop ? topList : list).map(card).join("")}</div><button type="button" class="arrow next" aria-label="${L("Suivants", "Next")}" hidden>${CHEV}</button></div>`;
  };
  const top = d.top || {};
  $("pPosts").innerHTML = state.sel === "instagram"
    ? row("ip", L("Derniers posts", "Latest posts"), posts.filter((x) => !x.reel), L("Top posts", "Top posts"), top.posts) +
      row("ir", L("Derniers Reels", "Latest Reels"), posts.filter((x) => x.reel), "Top Reels", top.reels)
    : state.sel === "tiktok"
    ? row("t", L("Derniers TikTok", "Latest TikToks"), posts, "Top TikTok", top.videos)
    : posts.some((x) => x.short) || top.videos
    ? row("v", L("Dernières vidéos", "Latest videos"), posts.filter((x) => !x.short), L("Top vidéos", "Top videos"), top.videos) +
      row("s", L("Derniers Shorts", "Latest Shorts"), posts.filter((x) => x.short), "Top Shorts", top.shorts)
    : state.sel === "twitch"
    ? row("p", L("Derniers lives", "Latest streams"), posts)
    : row("p", L("Dernières publications", "Latest posts"), posts);
  // Flèches de part et d'autre de chaque ligne : elles font défiler les publications (cachées quand il n'y a plus rien à voir)
  $("pPosts").querySelectorAll(".rail").forEach((rail) => {
    const strip = rail.querySelector(".posts"), prev = rail.querySelector(".prev"), next = rail.querySelector(".next");
    const update = () => {
      prev.hidden = strip.scrollLeft < 8;
      next.hidden = strip.scrollLeft + strip.clientWidth > strip.scrollWidth - 8;
    };
    const go = (dir) => strip.scrollBy({ left: dir * Math.max(200, strip.clientWidth * 0.85), behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    prev.addEventListener("click", () => go(-1));
    next.addEventListener("click", () => go(1));
    strip.addEventListener("scroll", update, { passive: true });
    new ResizeObserver(update).observe(strip);
    strip.querySelectorAll("img").forEach((i) => i.addEventListener("load", update));
    update();
  });
  // Shorts YouTube : au survol, la vidéo se lance en boucle, comme sur YouTube. Avec le son si le visiteur l'a activé
  // (bouton haut-parleur), sinon muette. Seulement avec une souris.
  const PREVIEW_VOLUME = 20; // sur 100
  if (matchMedia("(hover: hover) and (pointer: fine)").matches && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    $("pPosts").querySelectorAll(".post[data-yt]").forEach((el) => {
      let timer = null, guard = null, frame = null;
      const stop = () => { clearTimeout(timer); clearTimeout(guard); frame?.remove(); frame = null; el.classList.remove("previewing"); };
      const url = (id, muted) => `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&mute=${muted ? 1 : 0}&controls=0&loop=1&playlist=${id}&playsinline=1&modestbranding=1&rel=0&disablekb=1&iv_load_policy=3&enablejsapi=1`;
      el.addEventListener("mouseenter", () => {
        timer = setTimeout(() => {
          const id = el.dataset.yt;
          const withSound = !!window.mediakitSoundOn?.();
          frame = document.createElement("iframe");
          frame.className = "preview";
          frame.setAttribute("aria-hidden", "true");
          frame.tabIndex = -1;
          frame.allow = "autoplay; encrypted-media";
          frame.src = url(id, !withSound);
          // On n'affiche l'aperçu qu'une fois la lecture réellement démarrée (le lecteur le signale)
          frame.addEventListener("load", () => {
            const w = frame?.contentWindow;
            if (!w) return;
            w.postMessage(JSON.stringify({ event: "listening", id: 1, channel: "widget" }), "*");
            // Volume d'aperçu discret (les vidéos sont mixées fort) : réglé à plusieurs reprises le temps que le lecteur démarre
            [0, 400, 1000, 2000].forEach((d) => setTimeout(() => frame?.contentWindow?.postMessage(JSON.stringify({ event: "command", func: "setVolume", args: [PREVIEW_VOLUME] }), "*"), d));
          });
          el.prepend(frame);
          // Si le navigateur refuse le son, on relance la même vidéo en muet
          if (withSound) guard = setTimeout(() => { if (frame && !el.classList.contains("previewing")) frame.src = url(id, true); }, 2500);
        }, 450);
      });
      el._ytPlaying = () => el.classList.add("previewing");
      el._ytFrame = () => frame;
      el.addEventListener("mouseleave", stop);
      el.addEventListener("blur", stop);
    });
    if (!window.__ytPreviewListener) {
      window.__ytPreviewListener = true;
      addEventListener("message", (e) => {
        if (e.origin !== "https://www.youtube-nocookie.com" && e.origin !== "https://www.youtube.com") return;
        let d; try { d = JSON.parse(e.data); } catch { return; }
        const playing = (d.event === "infoDelivery" && d.info?.playerState === 1) || (d.event === "onStateChange" && d.info === 1);
        if (!playing) return;
        document.querySelectorAll(".post[data-yt]").forEach((el) => { if (el._ytFrame?.()?.contentWindow === e.source) el._ytPlaying(); });
      });
    }
  }
  // Reels Instagram (fichier vidéo) et TikTok (lecteur officiel) : même aperçu au survol que les Shorts
  if (matchMedia("(hover: hover) and (pointer: fine)").matches && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    $("pPosts").querySelectorAll(".post[data-vid], .post[data-tt]").forEach((el) => {
      let timer = null, node = null;
      const stop = () => { clearTimeout(timer); node?.remove(); node = null; el.classList.remove("previewing"); };
      const show = () => el.classList.add("previewing");
      el.addEventListener("mouseenter", () => {
        timer = setTimeout(() => {
          const withSound = !!window.mediakitSoundOn?.();
          if (el.dataset.vid) {
            const v = node = document.createElement("video");
            v.className = "preview";
            v.loop = true; v.playsInline = true; v.muted = !withSound; v.volume = PREVIEW_VOLUME / 100;
            v.src = el.dataset.vid;
            el.prepend(v);
            v.play().then(show).catch(() => { v.muted = true; v.play().then(show).catch(() => {}); }); // son refusé : on relance en muet
          } else {
            const f = node = document.createElement("iframe");
            f.className = "preview";
            f.setAttribute("aria-hidden", "true");
            f.tabIndex = -1;
            f.allow = "autoplay; encrypted-media";
            f.src = `https://www.tiktok.com/player/v1/${encodeURIComponent(el.dataset.tt)}?autoplay=1&muted=1&loop=1&controls=0&progress_bar=0&play_button=0&volume_control=0&fullscreen_button=0&timestamp=0&music_info=0&description=0&rel=0&native_context_menu=0&closed_caption=0`;
            f.addEventListener("load", () => {
              setTimeout(show, 600);
              if (withSound) setTimeout(() => {
                const w = f.contentWindow;
                w?.postMessage({ "x-tiktok-player": true, type: "volumeLevel", value: PREVIEW_VOLUME }, "*");
                w?.postMessage({ "x-tiktok-player": true, type: "unMute" }, "*");
              }, 700);
            });
            el.prepend(f);
          }
        }, 450);
      });
      el.addEventListener("mouseleave", stop);
      el.addEventListener("blur", stop);
    });
  }

  // Photos Instagram : le cadre prend le format réel de la photo (carré, portrait 4:5, paysage), comme sur Instagram
  $("pPosts").querySelectorAll(".post.photo").forEach((el) => {
    const url = (el.style.backgroundImage.match(/url\(["']?(.*?)["']?\)/) || [])[1];
    if (!url) return;
    const img = new Image();
    img.onload = () => { const r = img.naturalWidth / img.naturalHeight; if (r) el.style.aspectRatio = String(Math.min(1.91, Math.max(0.8, r))); };
    img.src = url;
  });
  $("pPosts").querySelectorAll("[data-row]").forEach((b) => b.addEventListener("click", () => {
    state.top[b.dataset.row] = b.dataset.top === "1";
    renderDetail();
  }));

  $("ranges").innerHTML = RANGES.map(([k, l]) => `<button type="button" data-r="${k}" aria-pressed="${k === state.range}">${l}</button>`).join("");
  document.querySelectorAll("#ranges button").forEach((b) =>
    b.addEventListener("click", () => { state.range = b.dataset.r; loadStats(); })
  );
  renderChart();
}

/* La courbe se dessine de gauche à droite (avec son remplissage), au moment où elle arrive à l'écran */
const DRAW_MS = 2000;
const drawIn = {
  id: "drawIn",
  beforeInit(chart) {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    chart.$fx = { start: null };
    const el = chart.canvas;
    chart.$io = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting) || chart.$fx.start != null) return;
      chart.$fx.start = performance.now();
      document.dispatchEvent(new CustomEvent("fx", { detail: { type: "draw" } }));
      chart.$io.disconnect();
      chart.draw();
    }, { threshold: 0.35 });
    chart.$io.observe(el);
  },
  beforeDatasetsDraw(chart) {
    const fx = chart.$fx;
    if (!fx || fx.done) return;
    const a = chart.chartArea;
    const t = fx.start == null ? 0 : Math.min(1, (performance.now() - fx.start) / DRAW_MS);
    const eased = 1 - Math.pow(1 - t, 3); // démarre vite, ralentit à l'arrivée
    const ctx = chart.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.rect(a.left - 6, 0, (a.right - a.left + 12) * eased, chart.height);
    ctx.clip();
    fx.clipped = true;
    if (t >= 1) fx.done = true;
    else if (fx.start != null) requestAnimationFrame(() => chart.draw());
  },
  afterDatasetsDraw(chart) {
    if (chart.$fx?.clipped) { chart.ctx.restore(); chart.$fx.clipped = false; }
  },
  afterDestroy(chart) { chart.$io?.disconnect(); },
};

function renderChart() {
  const P = state.data?.platforms || {};
  const p = state.sel;
  const series = (p && P[p]?.series.followers) || [];
  $("chartTitle").textContent = p ? L(`Croissance des ${PF[p].unit}`, `${PF[p].unit[0].toUpperCase()}${PF[p].unit.slice(1)} growth`) : L("Croissance", "Growth");

  const empty = series.length < 2;
  $("chartEmpty").textContent = P[p]?.manual
    ? L(`La courbe apparaîtra une fois ${PF[p].label} connecté.`, `The chart will appear once ${PF[p].label} is connected.`)
    : L("La courbe apparaîtra après quelques relevés (un toutes les 15 minutes).", "The chart will appear after a few data points (one every 15 minutes).");
  $("chartEmpty").hidden = !empty;
  $("chart").parentElement.hidden = empty;
  // Courbe plus courte que la période choisie (TikTok n'a pas d'historique, Instagram seulement 30 jours) : on le dit
  const note = $("chartNote");
  note.hidden = empty || !P[p]?.growth?.partial;
  if (!note.hidden) {
    const d0 = new Date(series[0][0] * 1000).toLocaleDateString(LOCALE, { day: "numeric", month: "long", year: "numeric" });
    note.textContent = L(`Historique disponible depuis le ${d0} : la courbe s'allonge chaque jour.`, `History available since ${d0}: the chart grows every day.`);
  }
  if (empty || !window.Chart) return;

  const color = css("--accent"), ink = css("--muted"), grid = css("--grid") || "rgba(21,21,46,.08)";
  const span = series.at(-1)[0] - series[0][0];
  const fmtDate = (t) => new Date(t).toLocaleDateString(LOCALE, span < 2 * 86400 ? { hour: "2-digit", minute: "2-digit" } : { day: "numeric", month: "short" });
  const data = series.map(([t, v]) => ({ x: t * 1000, y: v }));

  if (state.chart) state.chart.destroy();
  state.chart = new Chart($("chart"), {
    type: "line",
    plugins: [drawIn],
    data: { datasets: [{ data, borderColor: css("--ink"), backgroundColor: color + "88", fill: true, tension: 0.3, pointRadius: 0, pointHoverRadius: 4, borderWidth: 2.5 }] },
    options: {
      maintainAspectRatio: false,
      animation: false, // le tracé est géré par le plugin drawIn
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { title: (it) => new Date(it[0].parsed.x).toLocaleString(LOCALE, { dateStyle: "medium", timeStyle: "short" }), label: (it) => `${full.format(it.parsed.y)} ${PF[p].unit}` } },
      },
      scales: {
        x: { type: "linear", min: data[0].x, max: data.at(-1).x, grid: { display: false }, ticks: { color: ink, maxTicksLimit: 6, callback: (t, i, all) => { const s = fmtDate(t); return i > 0 && s === fmtDate(all[i - 1].value) ? "" : s; }, font: { family: "Poppins" } } },
        y: { grid: { color: grid }, border: { display: false }, ticks: { color: ink, precision: 0, callback: num, font: { family: "Poppins" } } },
      },
    },
  });
}

/* ---------- Bouton copier ---------- */
$("copy").addEventListener("click", () => {
  const btn = $("copy");
  try {
    navigator.clipboard.writeText($("email").textContent).then(() => {
      btn.textContent = L("Copié", "Copied"); setTimeout(() => (btn.textContent = L("Copier", "Copy")), 1600);
    }, () => {});
  } catch { /* navigateur sans presse-papiers */ }
});

/* ---------- Formulaire « Travaillons ensemble » ---------- */
const dlg = $("contactDlg"), form = $("contactForm"), msg = $("cfMsg");
const openForm = (e) => {
  if (!dlg.showModal) return; // très vieux navigateur : le lien mène à la section Contact
  e.preventDefault();
  msg.textContent = ""; msg.className = "mmsg";
  dlg.showModal();
  $("cfName").focus();
};
$("ctaMail").addEventListener("click", openForm);
$("ctaForm").addEventListener("click", openForm);
$("cfClose").addEventListener("click", () => dlg.close());
dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); }); // clic à côté de la fenêtre
$("cfDetails").addEventListener("input", (e) => { $("cfCount").textContent = e.target.value.length; });
form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const fail = (text) => { msg.textContent = text; msg.className = "mmsg ko"; };
  if (!form.checkValidity()) {
    const bad = form.querySelector(":invalid");
    bad?.focus();
    return fail(bad?.type === "email" && bad.value ? L("Cette adresse e-mail n'a pas l'air valide.", "That email address doesn't look valid.")
      : L("Merci de remplir votre nom, votre e-mail et les détails du projet.", "Please fill in your name, email and project details."));
  }
  const btn = $("cfSend"); btn.disabled = true;
  try {
    const r = await fetch("/api/contact", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...Object.fromEntries(new FormData(form)), lang: LANG }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return fail(j.error || L("L'envoi a échoué, réessaie dans un instant.", "Sending failed, please try again in a moment."));
    form.reset(); $("cfCount").textContent = "0";
    msg.textContent = L("Merci, votre message est bien arrivé ! Flowpy vous répond par e-mail.", "Thanks, your message was received! Flowpy will reply by email.");
    msg.className = "mmsg ok";
  } catch {
    fail(L("Pas de connexion. Réessayez, ou écrivez directement à Flowpy par e-mail.", "No connection. Try again, or email Flowpy directly."));
  } finally { btn.disabled = false; }
});

loadProfile().catch(() => {});
loadStats();
loadLive();
setInterval(loadStats, 5 * 60 * 1000); // les stats sont relevées toutes les 15 min
setInterval(loadLive, 60 * 1000);      // le statut live Twitch toutes les minutes
