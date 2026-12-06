/* Thèmes de couleurs du media kit.
   Chaque thème est une palette (fond, cartes, texte, deux accents, police des titres) dont on déduit toutes les
   variables CSS du site. Le thème « actuel » reproduit exactement les couleurs d'origine (rose pastel).
   Le thème affiché vient, dans l'ordre : de ?theme=… dans l'adresse (pour tester), du thème appliqué depuis
   /admin/themes, puis du thème « actuel ». */

export const DEFAULT_THEME = "actuel";

// Palettes : bg = fond, sf = cartes, ink = texte, a = accent, b = second accent, f = police des titres
const PALETTES = [
  { id: "actuel", name: "Actuel · rose pastel", base: true, mood: "Le thème d'origine du site, gardé tel quel pour comparer.", bg: "#FEC7D7", sf: "#EFB8C8", ink: "#0E172C", a: "#F582AE", b: "#B9A8F0", f: null, ideal: "Point de départ. Doux et lisible, mais loin de l'ambiance de tes contenus." },
  { id: "cine-chaud", name: "Ciné chaud", mood: "Noir-brun profond, rouge sang et orange ambre : tes miniatures deviennent le site.", bg: "#1A1511", sf: "#261F19", ink: "#F6F2EF", a: "#D04C43", b: "#D89241", f: "Anton", ideal: "La plus fidèle à ce que tu publies." },
  { id: "taxi-de-nuit", name: "Taxi de nuit", mood: "Le jaune du taxi de ta miniature sur un noir chaud.", bg: "#12100C", sf: "#1E1B14", ink: "#F6F2EF", a: "#F2C230", b: "#EE6A60", f: "Archivo Black", ideal: "Très lisible, très « pastille YouTube »." },
  { id: "spider-rouge", name: "Spider rouge", mood: "Rouge vif sur noir, tiré de ta bannière YouTube.", bg: "#140A0B", sf: "#221213", ink: "#F8F1EE", a: "#E23B33", b: "#FF8A5B", f: "Anton", ideal: "Percutante et horrifique. Le rouge domine." },
  { id: "orange-teal", name: "Orange & teal", mood: "Nuit bleutée et orange chaud, l'ambiance des films.", bg: "#0F1A24", sf: "#172836", ink: "#EEF3F6", a: "#E39A45", b: "#3D97D1", f: "Oswald", ideal: "Plus sobre et pro. Rassure les studios." },
  { id: "papier-sang", name: "Papier sang", mood: "Seule version claire : blanc cassé chaud, encre noire, rouge profond.", bg: "#F6F2EF", sf: "#EAE1DA", ink: "#1A1511", a: "#C23A31", b: "#85490C", f: "DM Serif Display", ideal: "Éditoriale et élégante, fond clair comme aujourd'hui." },
  { id: "rose-nuit", name: "Rose nuit", mood: "Ton rose gardé, sur un fond prune sombre.", bg: "#1C1117", sf: "#2A1B23", ink: "#FBEFF3", a: "#F582AE", b: "#FFC857", f: "Syne", ideal: "Changer sans rupture avec le site actuel." },
  { id: "citrouille", name: "Citrouille", mood: "Orange vif et jaune pâle sur brun : Halloween toute l'année.", bg: "#1F1510", sf: "#2D1E16", ink: "#FAF0E6", a: "#E8832A", b: "#D7C96B", f: "Unbounded", ideal: "Amusante et ronde, colle à l'humour." },
  { id: "cassette-vhs", name: "Cassette VHS", mood: "Sépia, rouge brique et vert-de-gris : vieille cassette d'horreur.", bg: "#221B16", sf: "#2E251E", ink: "#F1E6D0", a: "#C8553D", b: "#7FB3AB", f: "Chakra Petch", ideal: "Très rétro, une vraie personnalité." },
  { id: "jaune-danger", name: "Jaune danger", mood: "Noir et jaune d'avertissement, comme un ruban de scène de crime.", bg: "#0F0E0B", sf: "#1B1913", ink: "#F6F2EF", a: "#F2D24B", b: "#EE6A60", f: "Barlow Condensed", ideal: "Contraste maximal, à doser." },
  { id: "marecage", name: "Marécage", mood: "Vert poison sur noir-vert : la carte surprise.", bg: "#0D1410", sf: "#16221A", ink: "#EAF3EA", a: "#7BC96F", b: "#D7C96B", f: "Space Grotesk", ideal: "La plus éloignée de tes couleurs actuelles." },
];

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const lum = (h) => { const [r, g, b] = rgb(h).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const mix = (a, b, t) => "#" + rgb(a).map((v, i) => Math.round(v * t + rgb(b)[i] * (1 - t)).toString(16).padStart(2, "0")).join("");
const onColor = (bg) => (contrast("#0E0C0A", bg) >= contrast("#FFFFFF", bg) ? "#0E0C0A" : "#FFFFFF");
const trip = (h) => rgb(h).join(",");

function build(p) {
  if (p.base) {
    return {
      bg: "#FEC7D7", tile: "#EFB8C8", ink: "#0E172C", muted: "rgba(14,23,44,.74)", accent: "#F582AE", accent2: "#B9A8F0", card: "#FFFFFF",
      "on-accent": "#0E172C", "on-ink": "#FFFFFF", "ink-rgb": "14,23,44", "shadow-rgb": "14,23,44", grid: "rgba(21,21,46,.08)",
      up: "#14A111", down: "#C0233F", "good-bg": "#EAF6E9", "good-line": "#D2F8D1",
      "hero-a": "#F3A3C2", "hero-b": "#B9A8F0", "glow1": "245,130,174", "glow2": "185,168,240",
    };
  }
  const dark = lum(p.bg) < 0.3;
  return {
    bg: p.bg, tile: p.sf, ink: p.ink, muted: mix(p.ink, p.bg, 0.74), accent: p.a, accent2: p.b,
    card: dark ? mix("#FFFFFF", p.sf, 0.09) : "#FFFFFF",
    "on-accent": onColor(p.a), "on-ink": p.bg, "ink-rgb": trip(p.ink), "shadow-rgb": dark ? "0,0,0" : trip(p.ink),
    grid: `rgba(${trip(p.ink)},.1)`,
    up: dark ? "#5BD16A" : "#14A111", down: dark ? "#D63A44" : "#C0233F",
    "good-bg": dark ? mix("#5BD16A", p.bg, 0.14) : "#EAF6E9", "good-line": dark ? mix("#5BD16A", p.bg, 0.3) : "#D2F8D1",
    "chip-ink": p.b, "chip-line": p.b,
    "hero-a": mix(p.a, p.bg, dark ? 0.2 : 0.35), "hero-b": mix(p.b, p.bg, dark ? 0.2 : 0.35), glow1: trip(p.a), glow2: trip(p.b),
  };
}

export const THEMES = PALETTES.map((p) => ({
  id: p.id, name: p.name, base: !!p.base, mood: p.mood, ideal: p.ideal, font: p.f,
  palette: { bg: p.bg, sf: p.sf, ink: p.ink, a: p.a, b: p.b },
  vars: build(p),
}));

export const themeById = (id) => THEMES.find((t) => t.id === id) || null;

const esc = (s) => String(s).replace(/[<>&"]/g, "");

// Le bloc inséré dans <head> (après les feuilles de style, pour passer devant leurs valeurs par défaut)
export function themeHead(theme) {
  const v = { ...theme.vars };
  if (theme.font) v["font-display"] = `"${theme.font}",var(--font)`;
  const css = Object.entries(v).map(([k, val]) => `--${k}:${esc(val)}`).join(";");
  const font = theme.font
    ? `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=${esc(theme.font).replace(/ /g, "+")}${/Condensed|Chakra|Oswald|Syne|Unbounded|Space/.test(theme.font) ? ":wght@600;700" : ""}&display=swap">\n`
    : "";
  return `${font}<style id="theme">:root{${css}}</style>`;
}
