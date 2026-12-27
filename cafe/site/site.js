// Starts the barista's chat, using the hackathon's browser runtime unchanged.
const status = document.getElementById("assistant-status");
try {
  const base = new URL("./", import.meta.url).href,
    { boot } = await import("./runtime/index.js");
  const { engine } = await boot("#agent-app", {
    originUrl: base,
    sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", base).href,
  });
  const card = engine.onConsent;
  // Name the card and move to it, so a screen reader reads it and a stray Enter answers nothing.
  engine.onConsent = async (info) => {
    const answer = card(info),
      box = [...document.querySelectorAll("#ns-msgs .ns-consent")].pop(),
      title = box?.querySelector(".ns-consent-title");
    if (title) {
      box.setAttribute("role", "group");
      box.setAttribute("aria-label", title.textContent);
      title.tabIndex = -1;
      title.focus();
    }
    const decision = await answer;
    document.querySelector("#ns-input")?.focus();
    return decision;
  };
  const needsKey =
    !engine.mockLLM && !engine.publisherFundedLLM && (!engine.byokKey || engine.byokKey === "demo");
  status.textContent = needsKey
    ? "Add an AI key in the settings below to chat. The menu works without one."
    : "";
  const first = document.querySelector("#ns-msgs .ns-msg.bot");
  if (!needsKey && first) first.textContent = "Ask me about the drinks, or how long the walk is.";
} catch (error) {
  status.textContent = "The barista couldn't load. The menu still works.";
  console.error(error);
}
