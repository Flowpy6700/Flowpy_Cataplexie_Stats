/* Essai des thèmes : avec ?theme=… dans l'adresse, une petite barre permet de passer d'un thème à l'autre
   sur le vrai site. Elle n'existe pas pour un visiteur normal, et n'apparaît pas avec &bare=1 (comparaison dans l'admin). */
(() => {
  const q = new URLSearchParams(location.search);
  const cur = q.get("theme");
  if (!cur || q.has("bare")) return;
  fetch("/api/themes", { cache: "no-store" }).then((r) => r.json()).then((list) => {
    const i = list.findIndex((t) => t.id === cur);
    if (i < 0) return;
    const go = (d) => {
      const n = new URLSearchParams(location.search);
      n.set("theme", list[(i + d + list.length) % list.length].id);
      location.search = n.toString();
    };
    const bar = document.createElement("div");
    bar.setAttribute("role", "group");
    bar.setAttribute("aria-label", "Essai des thèmes");
    bar.style.cssText = "position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:2147483000;display:flex;align-items:center;gap:6px;background:#16142A;color:#fff;border-radius:999px;padding:6px 8px;font:600 14px system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.4)";
    const btn = (t, label, fn) => {
      const b = document.createElement("button");
      b.type = "button"; b.textContent = t; b.setAttribute("aria-label", label); b.onclick = fn;
      b.style.cssText = "all:unset;cursor:pointer;padding:6px 12px;border-radius:999px;background:#ffffff22";
      return b;
    };
    const name = document.createElement("span");
    name.textContent = `${list[i].name} · ${i + 1}/${list.length}`;
    name.style.cssText = "padding:0 6px;white-space:nowrap";
    const quit = btn("Quitter", "Quitter l'essai des thèmes", () => { const n = new URLSearchParams(location.search); n.delete("theme"); location.search = n.toString(); });
    bar.append(btn("◀", "Thème précédent", () => go(-1)), name, btn("▶", "Thème suivant", () => go(1)), quit);
    document.body.append(bar);
    addEventListener("keydown", (e) => { if (e.target.closest?.("input,textarea")) return; if (e.key === "ArrowLeft" && e.altKey) go(-1); if (e.key === "ArrowRight" && e.altKey) go(1); });
  }).catch(() => {});
})();
