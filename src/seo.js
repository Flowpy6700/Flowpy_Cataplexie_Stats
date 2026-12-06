/* Aperçu de lien (Discord, X, WhatsApp, LinkedIn…) et référencement.
   Les robots qui fabriquent les aperçus n'exécutent pas le JavaScript : les balises doivent donc être
   dans le HTML envoyé par le serveur. On les construit ici à partir du profil, dans la langue demandée. */

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// Les deux premières phrases de la bio, sans dépasser ~200 caractères (limite raisonnable pour une description)
function summary(text) {
  const t = String(text || "").replace(/\s+/g, " ").trim();
  const parts = t.match(/[^.!?]+[.!?]+/g) || [t];
  let out = "";
  for (const p of parts) {
    if ((out + p).length > 200) break;
    out += p;
  }
  return (out || t.slice(0, 200)).trim();
}

export function seoHead(profile, lang, base, bg = "#FEC7D7") {
  const en = lang === "en";
  const name = profile.name || "Media Kit";
  const title = en ? `${name} · Media Kit` : `${name} · Media Kit`;
  const description = summary((en && profile.bio_en) || profile.bio) ||
    (en ? `${name}: live stats and partnership info for game studios.` : `${name} : statistiques en direct et infos de partenariat pour les studios de jeux.`);
  const url = `${base}/`;
  const self = en ? `${url}?lang=en` : url;
  const image = `${base}/og.png`;
  const imageAlt = en ? `${name}: media kit with live stats` : `${name} : media kit avec statistiques en direct`;
  const sameAs = Object.values(profile.links || {}).map((u) => String(u).replace(/\?sub_confirmation=1$/, "")).filter(Boolean);
  const place = String(profile.location || "").split(",")[0].trim();
  const ld = {
    "@context": "https://schema.org",
    "@type": "Person",
    name,
    url,
    image,
    description,
    jobTitle: en ? "Content creator and streamer" : "Créateur de contenu et streamer",
    ...(place ? { homeLocation: { "@type": "Place", name: place } } : {}),
    knowsAbout: profile.tags || [],
    sameAs,
  };
  const tags = [
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(description)}">`,
    `<meta name="theme-color" content="${esc(bg)}">`,
    `<link rel="canonical" href="${esc(self)}">`,
    `<link rel="alternate" hreflang="fr" href="${esc(url)}">`,
    `<link rel="alternate" hreflang="en" href="${esc(`${url}?lang=en`)}">`,
    `<link rel="alternate" hreflang="x-default" href="${esc(url)}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="${esc(name)}">`,
    `<meta property="og:title" content="${esc(title)}">`,
    `<meta property="og:description" content="${esc(description)}">`,
    `<meta property="og:url" content="${esc(self)}">`,
    `<meta property="og:locale" content="${en ? "en_US" : "fr_FR"}">`,
    `<meta property="og:locale:alternate" content="${en ? "fr_FR" : "en_US"}">`,
    `<meta property="og:image" content="${esc(image)}">`,
    `<meta property="og:image:type" content="image/png">`,
    `<meta property="og:image:width" content="1200">`,
    `<meta property="og:image:height" content="630">`,
    `<meta property="og:image:alt" content="${esc(imageAlt)}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${esc(title)}">`,
    `<meta name="twitter:description" content="${esc(description)}">`,
    `<meta name="twitter:image" content="${esc(image)}">`,
    `<meta name="twitter:image:alt" content="${esc(imageAlt)}">`,
    `<link rel="icon" href="/favicon.svg?v=2" type="image/svg+xml">`,
    `<link rel="icon" href="/favicon.png?v=2" type="image/png" sizes="180x180">`,
    `<link rel="apple-touch-icon" href="/favicon.png?v=2">`,
    // « < » échappé dans le JSON pour qu'aucune valeur ne puisse refermer la balise script
    `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>`,
  ];
  return tags.join("\n");
}

export const robotsTxt = (base) =>
  `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /auth\nDisallow: /api\n\nSitemap: ${base}/sitemap.xml\n`;

export const sitemapXml = (base) =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n` +
  `  <url>\n    <loc>${base}/</loc>\n    <xhtml:link rel="alternate" hreflang="fr" href="${base}/"/>\n    <xhtml:link rel="alternate" hreflang="en" href="${base}/?lang=en"/>\n    <changefreq>daily</changefreq>\n  </url>\n</urlset>\n`;

// Icône d'onglet aux couleurs du thème Néon électrique : lettres dessinées en tracés (une police web ne se charge pas dans une icône)
export const faviconSvg =
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect x="4" y="4" width="56" height="56" rx="14" fill="#121A33" stroke="#3D7BFF" stroke-width="3.5"/><path d="M15 43V21h14M15 32h11" fill="none" stroke="#EAF1FF" stroke-width="5" stroke-linecap="square"/><path d="M50 21H39v22h11" fill="none" stroke="#EAF1FF" stroke-width="5" stroke-linecap="square"/><path d="M20 50h24" stroke="#6FE7FF" stroke-width="3" stroke-linecap="round"/></svg>`;
