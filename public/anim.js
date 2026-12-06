/* Animations du media kit : chiffres qui défilent et léger effet de profondeur sur le bandeau.
   Rien ne s'anime si le visiteur a demandé « réduire les animations ». */
(() => {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  /* ---- Chiffres qui défilent jusqu'à leur valeur (audience totale, temps forts) ---- */
  const NUM = /^(\D*?)(\d[\d   ,.]*\d|\d)(\s?[kKM]?)(\D*)$/;
  function parse(text) {
    const m = text.trim().match(NUM);
    if (!m) return null;
    const [, prefix, raw, unit, rest] = m;
    let body = raw, group = null, dec = null, decimals = 0;
    const space = raw.match(/[   ]/);
    if (space) { group = space[0]; body = raw.replace(/[   ]/g, ""); }
    else if (!unit && /^\d{1,3}([,.]\d{3})+$/.test(raw)) { group = raw[raw.search(/[,.]/)]; body = raw.split(group).join(""); }
    const d = body.match(/[,.](\d+)$/);
    if (d) { dec = body[body.length - d[1].length - 1]; decimals = d[1].length; body = body.slice(0, -d[1].length - 1) + "." + d[1]; }
    const value = parseFloat(body);
    if (!Number.isFinite(value)) return null;
    return {
      value,
      format(v) {
        const [i, f] = v.toFixed(decimals).split(".");
        const int = group ? i.replace(/\B(?=(\d{3})+(?!\d))/g, group) : i;
        return prefix + int + (f ? dec + f : "") + unit + rest;
      },
    };
  }

  // Le nombre est le premier morceau de texte de l'élément (une tuile « Résumé » a aussi un petit « +0,6 % » à côté)
  const numberNode = (el) => [...el.childNodes].find((n) => n.nodeType === 3 && /\d/.test(n.textContent));

  const running = new WeakSet();
  function countUp(el) {
    const node = numberNode(el);
    if (!node || running.has(el)) return;
    running.add(el);
    const original = node.textContent;
    const p = parse(original);
    if (!p || p.value === 0) return;
    document.dispatchEvent(new CustomEvent("fx", { detail: { type: "count" } }));
    const start = performance.now(), duration = 1300;
    const tick = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 4); // ralentit à l'arrivée
      node.textContent = t < 1 ? p.format(p.value * eased) : original;
      if (t < 1) requestAnimationFrame(tick);
      else running.delete(el);
    };
    requestAnimationFrame(tick);
  }

  // Quand le visiteur active le son, on rejoue l'intro pour qu'il en entende les sons :
  // entrée du bandeau, chiffres visibles qui remontent, courbe visible qui se redessine.
  const inView = (el) => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; };
  document.addEventListener("fx-replay", () => {
    document.querySelectorAll(".langbar, .avatar, .hero h1, .loc, .chip, .collab").forEach((el) => {
      el.style.animation = "none";
      void el.offsetWidth;
      el.style.animation = "";
    });
    document.querySelectorAll("#total, .hl b, .big").forEach((el) => { if (inView(el)) countUp(el); });
    const canvas = document.getElementById("chart");
    const chart = canvas && window.Chart && Chart.getChart(canvas);
    if (chart && chart.$fx && inView(canvas)) {
      chart.$fx.start = performance.now();
      chart.$fx.done = false;
      document.dispatchEvent(new CustomEvent("fx", { detail: { type: "draw" } }));
      chart.draw();
    }
  });

  const seen = new WeakSet();
  const io = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (e.isIntersecting) { io.unobserve(e.target); countUp(e.target); }
  }), { threshold: 0.5 });
  const scan = () => document.querySelectorAll("#total, .hl b, .big").forEach((el) => {
    if (seen.has(el) || !numberNode(el)) return;
    seen.add(el);
    io.observe(el);
  });
  new MutationObserver(scan).observe(document.body, { childList: true, subtree: true, characterData: true });
  scan();

  /* ---- Profondeur : le bandeau défile un peu moins vite que la page ---- */
  const cover = document.getElementById("cover");
  if (cover) {
    let queued = false;
    addEventListener("scroll", () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        cover.style.transform = `translate3d(0, ${Math.min(scrollY, 700) * 0.3}px, 0)`;
      });
    }, { passive: true });
  }
})();

/* Bouton « Me contacter » fixe sur mobile (affiché après le haut de page, caché devant la section Contact) */
(() => {
  const form = document.getElementById("ctaForm"), contact = document.getElementById("contact"), top = document.getElementById("ctaMail");
  if (!form || !contact) return;
  const b = document.createElement("button");
  b.type = "button";
  b.id = "stickyCta";
  b.className = "pill";
  b.textContent = (typeof EN !== "undefined" && EN) ? "Contact me" : "Me contacter";
  b.addEventListener("click", () => form.click());
  document.body.append(b);
  const seen = { top: true, contact: false };
  const update = () => b.classList.toggle("show", !seen.top && !seen.contact);
  const io = (el, key) => el && new IntersectionObserver(([e]) => { seen[key] = e.isIntersecting; update(); }).observe(el);
  io(top, "top");
  io(contact, "contact");
})();
