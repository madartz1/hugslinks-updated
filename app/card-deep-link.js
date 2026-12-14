// Direct preview links (?card=N) for Thanksgiving 2026, the one collection page without one
// (the others use their own code or approved-card-layout.js).
// It only presses that card's existing cover button, so pricing, checkout and delivery are unchanged.
// It never runs on checkout returns or delivered-card links (session_id or any #hash).
(() => {
  const params = new URLSearchParams(location.search);
  const card = params.get("card");
  if (card === null || !/^\d{1,2}$/.test(card) || params.has("session_id") || location.hash) return;
  const open = () => {
    const button = document.querySelector('#cards [data-card="' + card + '"]');
    if (button && !button.closest("[hidden]")) button.click();
  };
  if (document.readyState === "complete") open(); else window.addEventListener("load", open, { once: true });
})();
