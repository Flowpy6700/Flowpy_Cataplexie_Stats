const PF = {
  youtube:   { label: "YouTube",   unit: "abonnés" },
  twitch:    { label: "Twitch",    unit: "followers" },
  tiktok:    { label: "TikTok",    unit: "abonnés" },
  instagram: { label: "Instagram", unit: "abonnés" },
  discord:   { label: "Discord",   unit: "membres" },
};
const ORDER = Object.keys(PF);
const RANGES = [["7d", "7 j"], ["30d", "30 j"], ["90d", "90 j"], ["1y", "1 an"], ["all", "Tout"]];
const RANGE_TEXT = { "7d": "sur 7 jours", "30d": "sur 30 jours", "90d": "sur 90 jours", "1y": "sur 1 an", all: "depuis le début" };
const PERIOD_TEXT = { "7d": "7 derniers jours", "30d": "30 derniers jours", "90d": "90 derniers jours", "1y": "12 derniers mois", all: "tout l'historique" };

// L'adresse …/#discord ouvre directement la page Discord
const state = { range: "30d", sel: PF[location.hash.slice(1)] ? location.hash.slice(1) : null, data: null, live: null, chart: null, profile: null, top: {} };

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const compact = new Intl.NumberFormat("fr-FR", { notation: "compact", maximumFractionDigits: 1 });
const full = new Intl.NumberFormat("fr-FR");
const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const svg = (d) => (d ? `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>` : "");
const icon = (key) => svg(ICONS[key]);
const ui = (key) => svg(UI[key]);
// Chiffre exact sous 10 000 (1 260), abrégé au-delà (12,5 k)
const num = (v) => (v == null || !Number.isFinite(v) ? "—" : Math.abs(v) < 10000 ? full.format(Math.round(v)) : compact.format(v));
const pctText = (v) => `${v.toFixed(1).replace(".", ",")} %`;
const signed = (v, f = full.format) => `${v >= 0 ? "+" : "−"}${f(Math.abs(v))}`;
const platformOf = (text) => {
  const t = String(text).toLowerCase();
  if (/\b(x|twitter)\b/.test(t)) return "x";
  return [...ORDER, "threads"].find((k) => t.includes(k)) || null;
};
const dateFR = (ts, o) => new Date(ts * 1000).toLocaleString("fr-FR", o);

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
  $("tags").innerHTML = p.tags.map((t) => `<span class="chip">${esc(t)}</span>`).join("");

  $("emailLine").textContent = p.email ? `E-mail pour les partenariats : ${p.email}` : "";
  $("bio").textContent = p.bio;
  $("socials").innerHTML = (p.socials || []).map(([l, u]) =>
    `<a href="${esc(u)}" target="_blank" rel="noopener">${icon(platformOf(l))}${esc(l)}</a>`).join("");

  const a = p.audience;
  $("audSec").hidden = !a;
  if (a) {
    const gColors = ["var(--accent)", "var(--ink)", "var(--muted)"];
    const g = Object.entries(a.gender);
    $("gender").innerHTML = g.map(([, v], i) => `<i style="width:${v}%;background:${gColors[i]}"></i>`).join("");
    $("genderLegend").innerHTML = g.map(([k, v], i) => `<span><span class="dot" style="background:${gColors[i]}"></span>${esc(k)} <b>${v} %</b></span>`).join("");
    const bars = (rows) => {
      const m = Math.max(...rows.map((r) => r[1]));
      return rows.map(([k, v]) => `<div class="bar"><span>${esc(k)}</span><b>${String(v).replace(".", ",")} %</b><span class="t"><i style="width:${(v / m) * 100}%"></i></span></div>`).join("");
    };
    $("ages").innerHTML = bars(a.ages);
    $("countries").innerHTML = bars(a.countries);
    $("audSource").textContent = a.source ? `Source : ${a.source}` : "";
  }

  // Studios partenaires : { name, game, logo, url } (l'ancien format [nom, logo] reste accepté)
  const brands = (p.brands || []).map((b) => (Array.isArray(b) ? { name: b[0], logo: b[1] } : b)).filter((b) => b?.name);
  $("brandsSec").hidden = !brands.length;
  $("brands").innerHTML = brands.map((b) => {
    const inner = `<span class="logo">${b.logo ? `<img src="${esc(b.logo)}" alt="" loading="lazy">` : esc(b.name[0])}</span>` +
      `<span class="bname">${esc(b.name)}</span>${b.game ? `<span class="bgame">${esc(b.game)}</span>` : ""}`;
    return b.url ? `<a class="brand" href="${esc(b.url)}" target="_blank" rel="noopener">${inner}</a>` : `<div class="brand">${inner}</div>`;
  }).join("");

  $("offers").innerHTML = layout(p.offers.map(([t, pr, d]) => ({
    html: `<div class="tl">${icon(platformOf(t))}${esc(t)}</div><div class="price">${esc(pr)}</div><p>${esc(d)}</p>`, cls: "offer",
  })));
  $("email").textContent = p.email;
  $("mailto").href = $("ctaMail").href = `mailto:${p.email}`;
  $("foot").textContent = `${p.name} · Media kit · statistiques en direct`;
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

/* ---------- Stats en direct ---------- */
async function loadStats() {
  try {
    const res = await fetch(`/api/stats?range=${state.range}`);
    if (!res.ok) throw new Error();
    state.data = await res.json();
    renderStats();
  } catch {
    $("status").textContent = "Impossible de charger les statistiques pour le moment.";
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

function renderStats() {
  mergeManual();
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
  $("status").textContent = last ? `Dernier relevé : ${dateFR(last, { dateStyle: "long", timeStyle: "short" })}. Mise à jour automatique.` : "";
  renderDetail();
}

/* ---------- Page de chaque plateforme ---------- */
const tile = (icn, label, value, { sub = "", delta = null, meter = null, extra = "" } = {}) => ({ icn, label, value, sub, delta, meter, extra });

function groupsFor(p, d) {
  const m = d.metrics, a = d.agg || {}, r = RANGE_TEXT[state.range], g = d.growth;
  const followers = tile("people", PF[p].unit, num(m.followers), {
    delta: g?.pct != null && g.abs !== 0 ? `${g.abs > 0 ? "+" : "−"}${pctText(Math.abs(g.pct))} ${r}` : null,
  });
  const gained = tile("trend", "Nouveaux " + PF[p].unit, g ? signed(g.abs) : "—", { sub: r });
  const per = (total, count) => (total != null && count ? total / count : null);

  const recent = (m.avg_views != null) && [
    tile("eye", "Vues moyennes", num(m.avg_views), { sub: "10 dernières vidéos" }),
    ...(m.avg_likes != null ? [tile("heart", "J'aime moyens", num(m.avg_likes), { sub: "par vidéo" })] : []),
    ...(m.engagement != null ? [tile("smile", "Taux d'engagement", pctText(m.engagement), { sub: "(j'aime + commentaires) / vues" })] : []),
  ];
  if (p === "youtube") return [
    ["Résumé", [
      followers, gained, tile("eye", "Vues totales", num(m.views)),
      tile("play", "Vidéos", num(m.videos)), tile("eye", "Vues par vidéo", num(per(m.views, m.videos)), { sub: "depuis la création" }),
    ]],
    ...(recent ? [["Vidéos récentes", recent]] : []),
    ...(m.shorts_avg_views != null ? [["Shorts récents", [
      tile("eye", "Vues moyennes", num(m.shorts_avg_views), { sub: "10 derniers Shorts" }),
      ...(m.shorts_avg_likes != null ? [tile("heart", "J'aime moyens", num(m.shorts_avg_likes), { sub: "par Short" })] : []),
      ...(m.shorts_engagement != null ? [tile("smile", "Taux d'engagement", pctText(m.shorts_engagement), { sub: "(j'aime + commentaires) / vues" })] : []),
    ]]] : []),
  ];
  if (p === "twitch") {
    const l = state.live;
    return [
      ["Résumé", [followers, gained]],
      ["Live", [
        tile("play", "Statut", l?.live ? "En live" : "Hors ligne", { extra: l?.live && l.title ? `<div class="sub">${esc(l.title)}${l.game ? " · " + esc(l.game) : ""}</div>` : "" }),
        tile("people", "Spectateurs actuels", l?.live ? num(l.viewers) : "0"),
        tile("people", "Pic de spectateurs", num(a.viewers?.max), { sub: r }),
      ]],
      ...(m.avg_views != null ? [["Vidéos", [tile("eye", "Vues moyennes", num(m.avg_views), { sub: "10 dernières vidéos" })]]] : []),
    ];
  }
  if (p === "tiktok") return [
    ["Résumé", [
      followers, gained, tile("heart", "J'aime", num(m.likes)),
      tile("play", "Vidéos", num(m.videos)), tile("heart", "J'aime par vidéo", num(per(m.likes, m.videos)), { sub: "depuis la création" }),
    ]],
    ...(recent ? [["Vidéos récentes", recent]] : []),
  ];
  if (p === "instagram") return [
    ["Résumé", [followers, gained, tile("play", "Publications", num(m.posts))]],
    ...(m.avg_likes != null ? [["Publications récentes", [
      tile("heart", "J'aime moyens", num(m.avg_likes), { sub: "10 dernières publications" }),
      ...(m.avg_comments != null ? [tile("chat", "Commentaires moyens", num(m.avg_comments), { sub: "par publication" })] : []),
      ...(m.engagement != null ? [tile("smile", "Taux d'engagement", pctText(m.engagement), { sub: "(j'aime + commentaires) / abonnés" })] : []),
    ]]] : []),
  ];
  if (p === "discord") {
    const presence = m.followers ? (m.online / m.followers) * 100 : null;
    const created = d.info.created;
    return [
      ["Résumé", [
        followers,
        tile("smile", "En ligne", num(m.online), { sub: "en ce moment" }),
        tile("smile", "Taux de présence", presence == null ? "—" : pctText(presence), { meter: presence }),
      ]],
      ["Activité", [
        tile("trend", "Pic en ligne", num(a.online?.max), { sub: r }),
        tile("people", "Moyenne en ligne", num(a.online?.avg), { sub: r }),
        gained,
      ]],
      ["Serveur", [
        tile("star", "Boosts", num(m.boosts), { sub: `niveau ${d.info.boost_tier ?? 0}` }),
        tile("chat", "Salons textuels", num(m.text_channels)),
        tile("mic", "Salons vocaux", num(m.voice_channels)),
        tile("tag", "Rôles", num(m.roles)),
        tile("smile", "Émojis", num(m.emojis)),
        tile("clock", "Créé le", created ? dateFR(created, { day: "numeric", month: "short", year: "numeric" }) : "—"),
      ]],
    ];
  }
  return [["Résumé", [followers]]];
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

  $("pftabs").innerHTML = list.map((k) =>
    `<button type="button" role="tab" data-p="${k}" aria-selected="${k === p}" aria-controls="panel" title="${PF[k].label}">${icon(k)}${esc(handleOf(k))}</button>`).join("");
  document.querySelectorAll("#pftabs button").forEach((b) =>
    b.addEventListener("click", () => { state.sel = b.dataset.p; state.picked = true; history.replaceState(null, "", `#${state.sel}`); renderDetail(); })
  );

  $("pName").textContent = def.label;
  $("pHandle").textContent = p === "discord" ? d.info.name || "" : d.info.handle || "";
  const manualDate = typeof d.manual === "string" ? new Date(d.manual).toLocaleDateString("fr-FR", { day: "numeric", month: "short" }) : "";
  $("pSync").innerHTML = d.manual
    ? `Chiffres déclarés${manualDate ? ` le ${esc(manualDate)}` : ""}`
    : d.ts
      ? `${ui("check")}Synchronisé avec ${def.label} le ${esc(dateFR(d.ts, { day: "numeric", month: "short" }))}`
      : `En attente de ${def.label}`;
  $("pPeriod").textContent = d.manual
    ? `Synchronisation automatique bientôt disponible`
    : `Données des ${PERIOD_TEXT[state.range]}${d.ts ? ` / Mis à jour le ${dateFR(d.ts, { day: "numeric", month: "short" })}` : ""}`;

  // Bandeau vert quand ça progresse (uniquement des faits mesurés)
  const g = d.growth;
  $("pBanner").hidden = !(g && g.abs > 0);
  if (g && g.abs > 0) {
    $("pBanner").innerHTML = `${ui("check")}<div><b>En croissance</b><br>${esc(handleOf(p))} a gagné <b>${signed(g.abs)} ${def.unit}</b>${g.pct != null ? ` (+${pctText(g.pct)})` : ""} ${RANGE_TEXT[state.range]}.</div>`;
  }

  // Chiffres manuels : pas de coche « vérifié » et pas de cases vides (pas d'historique)
  $("pGroups").innerHTML = groupsFor(p, d)
    .map(([title, tiles]) => [title, d.manual ? tiles.filter((t) => t.value !== "—") : tiles])
    .filter(([, tiles]) => tiles.length)
    .map(([title, tiles]) => `<h3 class="sh">${title}</h3><div class="grid">${layout(tiles.map((t) => ({
      html: d.manual ? tileHTML(t).replace(/<svg class="ico chk"[\s\S]*?<\/svg>/, "") : tileHTML(t),
    })))}</div>`).join("");

  // Dernières publications : vignettes défilantes avec vues, j'aime, commentaires
  const posts = (d.posts || []).filter((x) => x.thumb);
  // Dernières publications : vignettes défilantes avec vues, j'aime, commentaires (YouTube : vidéos et Shorts séparés)
  const card = (x) => {
    const pill = (icn, v) => (v == null ? "" : `<span class="pill-stat">${ui(icn)}${num(v)}</span>`);
    return `<a class="post${x.vertical ? " tall" : ""}" href="${esc(x.url)}" target="_blank" rel="noopener" title="${esc(x.title)}" style="background-image:${[x.thumb, x.thumb2].filter(Boolean).map((u) => `url('${esc(encodeURI(u).replace(/'/g, "%27"))}')`).join(",")}">
      ${x.reel ? '<span class="tag-reel">Reel</span>' : ""}${x.photo ? "" : `<span class="play">${ui("play")}</span>`}
      <span class="stats">${pill("eye", x.views)}${pill("heart", x.likes)}${pill("chat", x.comments)}</span></a>`;
  };
  // Une ligne = un titre + (si un classement existe) un sélecteur « Récentes / Top »
  const row = (id, title, list, topTitle, topList) => {
    if (!list.length && !topList?.length) return "";
    const showTop = topList?.length && state.top[id];
    const seg = topList?.length
      ? `<div class="seg" role="group" aria-label="${esc(title)}">${[["0", "Récentes"], ["1", "Top"]].map(([v, l]) =>
          `<button type="button" data-row="${id}" data-top="${v}" aria-pressed="${String(!!showTop === (v === "1"))}">${l}</button>`).join("")}</div>`
      : "";
    return `<div class="charthead"><h3>${showTop ? topTitle : title}</h3>${seg}</div><div class="posts">${(showTop ? topList : list).map(card).join("")}</div>`;
  };
  const top = d.top || {};
  $("pPosts").innerHTML = posts.some((x) => x.short) || top.videos
    ? row("v", "Dernières vidéos", posts.filter((x) => !x.short), "Top vidéos", top.videos) +
      row("s", "Derniers Shorts", posts.filter((x) => x.short), "Top Shorts", top.shorts)
    : row("p", "Dernières publications", posts);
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

function renderChart() {
  const P = state.data?.platforms || {};
  const p = state.sel;
  const series = (p && P[p]?.series.followers) || [];
  $("chartTitle").textContent = p ? `Croissance des ${PF[p].unit}` : "Croissance";

  const empty = series.length < 2;
  $("chartEmpty").textContent = P[p]?.manual
    ? `La courbe apparaîtra une fois ${PF[p].label} connecté.`
    : "La courbe apparaîtra après quelques relevés (un toutes les 15 minutes).";
  $("chartEmpty").hidden = !empty;
  $("chart").parentElement.hidden = empty;
  if (empty || !window.Chart) return;

  const color = css("--accent"), ink = css("--muted"), grid = "rgba(21,21,46,.08)";
  const span = series.at(-1)[0] - series[0][0];
  const fmtDate = (t) => new Date(t).toLocaleDateString("fr-FR", span < 2 * 86400 ? { hour: "2-digit", minute: "2-digit" } : { day: "numeric", month: "short" });
  const data = series.map(([t, v]) => ({ x: t * 1000, y: v }));

  if (state.chart) state.chart.destroy();
  state.chart = new Chart($("chart"), {
    type: "line",
    data: { datasets: [{ data, borderColor: css("--ink"), backgroundColor: color + "88", fill: true, tension: 0.3, pointRadius: 0, pointHoverRadius: 4, borderWidth: 2.5 }] },
    options: {
      maintainAspectRatio: false,
      animation: matchMedia("(prefers-reduced-motion: reduce)").matches ? false : { duration: 400 },
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { title: (it) => new Date(it[0].parsed.x).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" }), label: (it) => `${full.format(it.parsed.y)} ${PF[p].unit}` } },
      },
      scales: {
        x: { type: "linear", min: data[0].x, max: data.at(-1).x, grid: { display: false }, ticks: { color: ink, maxTicksLimit: 6, callback: fmtDate, font: { family: "Poppins" } } },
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
      btn.textContent = "Copié"; setTimeout(() => (btn.textContent = "Copier"), 1600);
    }, () => {});
  } catch { /* navigateur sans presse-papiers */ }
});

loadProfile().catch(() => {});
loadStats();
loadLive();
setInterval(loadStats, 5 * 60 * 1000); // les stats sont relevées toutes les 15 min
setInterval(loadLive, 60 * 1000);      // le statut live Twitch toutes les minutes
