/* Sons du media kit, générés dans le navigateur (aucun fichier audio).
   Désactivés par défaut : le visiteur les active avec le bouton en haut à droite, son choix est mémorisé. */
(() => {
  const isEN = typeof EN !== "undefined" && EN; // langue détectée par app.js
  const KEY = "mediakit-sound";
  let enabled = localStorage.getItem(KEY) !== "0"; // activés d'office : seul un choix explicite « coupé » les désactive
  let ctx = null, master = null;

  const ensure = () => {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.8; // volume général : bruitages d'interface autour de -18 dBFS en crête (repère courant pour le web)
      const limiter = ctx.createDynamicsCompressor(); // évite la saturation quand plusieurs sons se superposent
      limiter.threshold.value = -14; // plafond : rien ne dépasse environ -12 dBFS, même si plusieurs sons se superposent
      limiter.knee.value = 8;
      limiter.ratio.value = 20;
      master.connect(limiter).connect(ctx.destination);
    }
    if (ctx.state === "suspended") ctx.resume();
    return true;
  };

  window.mediakitSoundOn = () => enabled && !!ctx; // utilisé par l'aperçu vidéo des Shorts
  const on = () => {
    if (!enabled || !ctx) return false;
    if (ctx.state === "suspended") ctx.resume(); // le son part dès que le navigateur a réveillé l'audio
    return ctx.state !== "closed";
  };
  const LOUD = 2; // gain commun à tous les sons

  /* Un petit son = oscillateur + enveloppe */
  function tone({ freq = 800, to = null, dur = 0.06, vol = 0.06, type = "sine", at = 0 }) {
    if (!on()) return;
    const t = ctx.currentTime + at;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol * LOUD, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  /* Souffle : bruit filtré dont la fréquence monte (courbe qui se dessine, changement de page) */
  function whoosh({ dur = 0.3, from = 300, to = 2600, vol = 0.07 }) {
    if (!on()) return;
    const t = ctx.currentTime;
    const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = "bandpass";
    f.Q.value = 1.2;
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol * LOUD, t + dur * 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(master);
    src.start(t);
  }

  const SFX = {
    // chiffres qui montent : une série de tics de plus en plus aigus, puis une petite note
    count() {
      const n = 11;
      for (let i = 0; i < n; i++) tone({ freq: 700 + i * 70, dur: 0.035, vol: 0.035, type: "triangle", at: (i / n) * 1.15 });
      tone({ freq: 1318, dur: 0.22, vol: 0.05, at: 1.3 });
      tone({ freq: 1760, dur: 0.3, vol: 0.03, at: 1.36 });
    },
    // courbe qui se dessine
    draw() { whoosh({ dur: 2, from: 250, to: 3200, vol: 0.05 }); },
    swish() { whoosh({ dur: 0.28, from: 500, to: 2400, vol: 0.05 }); },
    // flèches des lignes de publications : petit souffle qui monte vers la droite, qui descend vers la gauche
    slide(dir) { whoosh({ dur: 0.22, from: dir > 0 ? 700 : 2200, to: dir > 0 ? 2200 : 700, vol: 0.05 }); },
    click() { tone({ freq: 620, to: 300, dur: 0.09, vol: 0.07 }); },
    hover() { tone({ freq: 880, dur: 0.035, vol: 0.02 }); },
    // Connexion à un salon vocal : trois notes « pincées » courtes et rondes, qui montent par quartes (mi - la - ré),
    // avec une attaque brillante et un écho léger, dans l'esprit du son de connexion à un salon vocal
    discord() {
      const notes = [659, 880, 1175];
      notes.forEach((f, i) => {
        const at = i * 0.075;
        tone({ freq: f, dur: 0.13, vol: 0.09, at });                          // corps de la note
        tone({ freq: f * 2, dur: 0.045, vol: 0.03, type: "triangle", at });    // brillance de l'attaque
        tone({ freq: f, dur: 0.16, vol: 0.03, at: at + 0.12 });                // écho
      });
      tone({ freq: 1760, dur: 0.28, vol: 0.022, at: 0.2 });                    // petite résonance finale
    },
    on() { tone({ freq: 523, dur: 0.12, vol: 0.06 }); tone({ freq: 784, dur: 0.16, vol: 0.06, at: 0.09 }); },
  };

  // Une série de chiffres à la fois, et jamais deux fois de suite en moins de 2 s
  let lastCount = 0, lastHover = 0;
  document.addEventListener("fx", (e) => {
    const type = e.detail?.type;
    if (type === "count") {
      const n = performance.now();
      if (n - lastCount < 1200) return;
      lastCount = n;
      SFX.count();
    } else if (type === "draw") SFX.draw();
  });

  // Survols et clics (souris seulement)
  const fine = matchMedia("(hover: hover) and (pointer: fine)").matches;
  if (fine) {
    document.addEventListener("pointerover", (e) => {
      if (!enabled) return;
      const el = e.target.closest?.(".tile, .hl, .brands > *, .post, .pill, .ghost, .socials a, .counts a, .arrow, [role=tab]");
      if (!el || el.contains(e.relatedTarget)) return;
      const n = performance.now();
      if (n - lastHover < 90) return;
      lastHover = n;
      SFX.hover();
    });
  }
  document.addEventListener("click", (e) => {
    if (!enabled) return;
    const ar = e.target.closest?.(".arrow");
    if (ar) return SFX.slide(ar.classList.contains("prev") ? -1 : 1);
    const t = e.target.closest?.("[role=tab], #ranges button, .seg button");
    if (t) return t.dataset?.p === "discord" ? SFX.discord() : SFX.swish();
    if (e.target.closest?.(".pill, .ghost, .socials a, .counts a, .post")) SFX.click();
  });

  /* ---- Bouton son, à côté de FR / EN ---- */
  const ICON_ON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9v6h4l5 4V5L7 9H3zm13.5 3A4.5 4.5 0 0 0 14 8v8a4.5 4.5 0 0 0 2.5-4zM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z"/></svg>';
  const ICON_OFF = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9v6h4l5 4V5L7 9H3zm13.6 3 2.4-2.4-1.4-1.4-2.4 2.4-2.4-2.4-1.4 1.4 2.4 2.4-2.4 2.4 1.4 1.4 2.4-2.4 2.4 2.4 1.4-1.4-2.4-2.4z"/></svg>';
  const bar = document.querySelector(".langbar");
  if (!bar) return;
  const btn = document.createElement("button");
  btn.type = "button";
  btn.id = "sndBtn";
  const paint = () => {
    btn.setAttribute("aria-pressed", String(enabled));
    btn.innerHTML = enabled ? ICON_ON : ICON_OFF;
    const label = enabled ? (isEN ? "Sound on, click to mute" : "Son activé, cliquer pour couper") : (isEN ? "Turn sound on" : "Activer le son");
    btn.setAttribute("aria-label", label);
    btn.title = label;
  };
  paint();
  btn.addEventListener("click", () => {
    enabled = !enabled;
    localStorage.setItem(KEY, enabled ? "1" : "0");
    paint();
    if (enabled && ensure()) {
      setTimeout(SFX.on, 30);
      setTimeout(() => document.dispatchEvent(new Event("fx-replay")), 350); // l'intro se rejoue, avec les sons
    }
  });
  bar.prepend(btn);

  // Sons actifs d'office : le navigateur n'autorise l'audio qu'après un premier geste (clic, touche).
  // Dès ce geste, on réveille l'audio et l'intro se rejoue une fois pour qu'on entende les premiers sons.
  if (enabled) {
    const wake = () => {
      removeEventListener("pointerdown", wake, true);
      removeEventListener("keydown", wake, true);
      if (ensure()) setTimeout(() => document.dispatchEvent(new Event("fx-replay")), 150);
    };
    addEventListener("pointerdown", wake, true);
    addEventListener("keydown", wake, true);
  }
})();
