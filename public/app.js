const PF = {
  youtube:   { label: "YouTube",   unit: "abonnés",   color: "--yt", extra: [["views", "Vues totales"], ["videos", "Vidéos"]] },
  twitch:    { label: "Twitch",    unit: "followers", color: "--tw", extra: [] },
  tiktok:    { label: "TikTok",    unit: "abonnés",   color: "--tt", extra: [["likes", "J'aime"], ["videos", "Vidéos"]] },
  instagram: { label: "Instagram", unit: "abonnés",   color: "--ig", extra: [["posts", "Publications"]] },
  discord:   { label: "Discord",   unit: "membres",   color: "--dc", extra: [["online", "En ligne"]] },
};
const ORDER = Object.keys(PF);
const RANGES = [["7d", "7 j"], ["30d", "30 j"], ["90d", "90 j"], ["1y", "1 an"], ["all", "Tout"]];
const RANGE_TEXT = { "7d": "sur 7 jours", "30d": "sur 30 jours", "90d": "sur 90 jours", "1y": "sur 1 an", all: "depuis le début" };

const state = { range: "30d", sel: null, data: null, live: null, chart: null, profile: null };

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const compact = new Intl.NumberFormat("fr-FR", { notation: "compact", maximumFractionDigits: 1 });
const full = new Intl.NumberFormat("fr-FR");
const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

function growthHTML(g, unitless) {
  if (!g || g.abs === 0) return `<span class="growth flat">${g ? "Stable" : "Croissance visible après quelques relevés"}</span>`;
  const up = g.abs > 0;
  const pct = g.pct == null ? "" : ` (${up ? "+" : "−"}${Math.abs(g.pct).toFixed(1).replace(".", ",")} %)`;
  return `<span class="growth ${up ? "up" : "down"}">${up ? "+" : "−"}${full.format(Math.abs(g.abs))}${pct}${unitless ? "" : " " + RANGE_TEXT[state.range]}</span>`;
}

/* ---------- Profil (texte modifiable dans profile.json) ---------- */
async function loadProfile() {
  const p = await (await fetch("profile.json", { cache: "no-cache" })).json();
  state.profile = p;
  document.title = `${p.name} · Media Kit`;
  $("initials").textContent = p.name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  if (p.photo) $("initials").innerHTML = `<img src="${esc(p.photo)}" alt="">`;
  $("name").textContent = p.name;
  $("handle").textContent = p.handle;
  $("bio").textContent = p.bio;
  $("tags").innerHTML = p.tags.map((t) => `<span class="tag">${esc(t)}</span>`).join("");

  $("socials").innerHTML = (p.socials || []).map(([l, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(l)}</a>`).join("");

  const a = p.audience;
  $("audSec").hidden = !a;
  if (a) {
  const gColors = ["var(--accent)", "var(--accent2)", "var(--muted)"];
  const g = Object.entries(a.gender);
  $("gender").innerHTML = g.map(([, v], i) => `<i style="width:${v}%;background:${gColors[i]}"></i>`).join("");
  $("genderLegend").innerHTML = g.map(([k, v], i) => `<span><span class="dot" style="background:${gColors[i]}"></span>${esc(k)} <b>${v} %</b></span>`).join("");
  const bars = (rows) => {
    const m = Math.max(...rows.map((r) => r[1]));
    return rows.map(([k, v]) => `<div class="bar"><span>${esc(k)}</span><span class="t"><i style="width:${(v / m) * 100}%"></i></span><b>${v} %</b></div>`).join("");
  };
  $("ages").innerHTML = bars(a.ages);
  $("countries").innerHTML = bars(a.countries);
  $("audSource").textContent = a.source ? `Source : ${a.source}` : "";
  }

  $("brandsSec").hidden = !p.brands.length;
  $("brands").innerHTML = p.brands.map(([b, d]) => `<div class="brand">${esc(b)}<small>${esc(d)}</small></div>`).join("");
  $("offers").innerHTML = p.offers.map(([t, pr, d]) => `<div class="offer"><span class="label">${esc(t)}</span><span class="price">${esc(pr)}</span><p>${esc(d)}</p></div>`).join("");
  $("email").textContent = p.email;
  $("foot").textContent = `${p.name} · Media kit · statistiques en direct`;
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
    renderLive();
  } catch { /* le live est un bonus, on ignore les erreurs */ }
}

function available() {
  const P = state.data?.platforms || {};
  return ORDER.filter((p) => P[p] && (P[p].metrics.followers != null || P[p].series.followers));
}

function renderStats() {
  const P = state.data.platforms;
  const list = available();

  // Totaux
  const total = list.reduce((s, p) => s + (P[p].metrics.followers || 0), 0);
  $("total").textContent = list.length ? compact.format(total) : "—";
  const gained = list.reduce((s, p) => s + (P[p].growth?.abs || 0), 0);
  const anyGrowth = list.some((p) => P[p].growth);
  $("growthLabel").textContent = `Croissance ${RANGE_TEXT[state.range]}`;
  $("totalGrowth").innerHTML = anyGrowth ? `${gained >= 0 ? "+" : "−"}${compact.format(Math.abs(gained))}` : "—";

  // Cartes
  if (!list.includes(state.sel)) state.sel = list.slice().sort((a, b) => (P[b].metrics.followers || 0) - (P[a].metrics.followers || 0))[0] || null;
  $("platforms").innerHTML = list.length
    ? list.map((p) => {
        const d = P[p], def = PF[p];
        const link = state.profile?.links?.[p] || d.info.url;
        const extra = def.extra
          .filter(([m]) => d.metrics[m] != null)
          .map(([m, label]) => `<dt>${label}</dt><dd>${compact.format(d.metrics[m])}</dd>`).join("");
        return `<button type="button" class="pf" data-p="${p}" style="--pc:var(${def.color})" aria-pressed="${p === state.sel}">
          <header><h3>${def.label}</h3><span class="h">${esc(d.info.handle || "")}</span></header>
          <div><div class="main">${d.metrics.followers != null ? full.format(d.metrics.followers) : "—"}</div>
          <div class="label" style="margin-top:4px">${def.unit}</div></div>
          ${growthHTML(d.growth)}
          ${p === "twitch" ? '<div id="liveSlot"></div>' : ""}
          ${extra ? `<dl>${extra}</dl>` : ""}
          ${link ? `<span class="h">${esc(link.replace(/^https?:\/\/(www\.)?/, ""))}</span>` : ""}
        </button>`;
      }).join("")
    : '<p class="empty">Les statistiques apparaîtront après le premier relevé.</p>';
  document.querySelectorAll(".pf").forEach((el) =>
    el.addEventListener("click", () => { state.sel = el.dataset.p; renderStats(); })
  );

  const last = Math.max(0, ...list.map((p) => P[p].ts || 0));
  $("status").textContent = last
    ? `Dernier relevé : ${new Date(last * 1000).toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short" })}. Mise à jour automatique.`
    : "";
  renderLive();
  renderChart();
}

function renderLive() {
  const slot = $("liveSlot");
  if (!slot) return;
  const l = state.live;
  slot.innerHTML = l?.live
    ? `<span class="live">EN LIVE · ${full.format(l.viewers)} spectateurs</span><p class="livetitle">${esc(l.title)}${l.game ? " · " + esc(l.game) : ""}</p>`
    : "";
}

function renderChart() {
  const P = state.data?.platforms || {};
  const p = state.sel;
  const series = (p && P[p]?.series.followers) || [];
  $("chartTitle").textContent = p ? `Croissance ${PF[p].label}` : "Croissance";
  $("ranges").innerHTML = RANGES.map(([k, l]) => `<button type="button" data-r="${k}" aria-pressed="${k === state.range}">${l}</button>`).join("");
  document.querySelectorAll("#ranges button").forEach((b) =>
    b.addEventListener("click", () => { state.range = b.dataset.r; loadStats(); })
  );

  const empty = series.length < 2;
  $("chartEmpty").hidden = !empty;
  $("chart").parentElement.hidden = empty;
  if (empty || !window.Chart) return;

  const color = css(PF[p].color);
  const ink = css("--muted"), grid = css("--line");
  const span = series.at(-1)[0] - series[0][0];
  const fmtDate = (t) => new Date(t).toLocaleDateString("fr-FR", span < 2 * 86400 ? { hour: "2-digit", minute: "2-digit" } : { day: "numeric", month: "short" });
  const data = series.map(([t, v]) => ({ x: t * 1000, y: v }));

  if (state.chart) state.chart.destroy();
  state.chart = new Chart($("chart"), {
    type: "line",
    data: { datasets: [{ data, borderColor: color, backgroundColor: color + "22", fill: true, tension: 0.3, pointRadius: 0, pointHoverRadius: 4, borderWidth: 2.5 }] },
    options: {
      maintainAspectRatio: false,
      animation: matchMedia("(prefers-reduced-motion: reduce)").matches ? false : { duration: 400 },
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { title: (it) => new Date(it[0].parsed.x).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" }), label: (it) => `${full.format(it.parsed.y)} ${PF[p].unit}` } },
      },
      scales: {
        x: { type: "linear", min: data[0].x, max: data.at(-1).x, grid: { display: false }, ticks: { color: ink, maxTicksLimit: 6, callback: fmtDate } },
        y: { grid: { color: grid }, ticks: { color: ink, callback: (v) => compact.format(v) } },
      },
    },
  });
}

/* ---------- Divers ---------- */
$("copy").addEventListener("click", () => {
  const email = $("email").textContent;
  const done = () => { $("copy").textContent = "Copié"; setTimeout(() => ($("copy").textContent = "Copier"), 1600); };
  const fallback = () => getSelection().selectAllChildren($("email"));
  try { navigator.clipboard.writeText(email).then(done, fallback); } catch { fallback(); }
});
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", renderChart);

loadProfile().catch(() => {});
loadStats();
loadLive();
setInterval(loadStats, 5 * 60 * 1000); // les stats sont relevées toutes les 15 min
setInterval(loadLive, 60 * 1000);      // le statut live Twitch toutes les minutes
