// Only for filming the demo on this computer: lets Songs Away's /demo page press the café's buttons. The real site doesn't include it.
try {
  localStorage.removeItem("tinleaf-cafe-order");
} catch {
  /* private mode */
}

const later = window.setTimeout.bind(window);
window.setTimeout = (f, ms, ...a) => later(f, ms === 8000 ? 1200 : ms, ...a);
addEventListener("message", (e) => {
  if (e.origin !== "http://localhost:3000" || !e.data?.film) return;
  const el = document.querySelector(e.data.sel),
    r = el?.getBoundingClientRect();
  if (e.data.op === "click") el?.click();
  e.source.postMessage(
    {
      film: true,
      id: e.data.id,
      text: el && r.width ? el.textContent : "",
      x: r ? r.left + r.width / 2 : 0,
      y: r ? r.top + r.height / 2 : 0,
      w: r?.width ?? 0,
      h: r?.height ?? 0,
    },
    e.origin,
  );
});
