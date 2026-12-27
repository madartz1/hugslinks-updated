"use strict";
(() => {
  const section = document.getElementById("homepage-card-showcase");
  if (!section) return;
  const track = section.querySelector("#homepage-card-carousel");
  const cards = [...track.querySelectorAll(".showcase-card")];
  const previous = section.querySelector("#homepage-carousel-prev");
  const next = section.querySelector("#homepage-carousel-next");
  const toggle = section.querySelector("#homepage-carousel-pause");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let paused = reduced.matches, interacting = false, hovering = false, focused = false;
  const maxScroll = () => Math.max(0, track.scrollWidth - track.clientWidth);
  function turn(direction, loop = false) {
    if (!cards.length || maxScroll() <= 2) return;
    const left = track.scrollLeft, edge = track.getBoundingClientRect().left;
    const points = cards.map(card => Math.min(maxScroll(), Math.max(0, card.getBoundingClientRect().left - edge + left - 4)));
    const target = direction > 0 ? points.find(point => point > left + 6) : points.slice().reverse().find(point => point < left - 6);
    const destination = target ?? (direction > 0 ? (loop ? 0 : maxScroll()) : 0);
    track.scrollTo({left: destination, behavior: reduced.matches ? "auto" : "smooth"});
  }
  function renderToggle() {
    toggle.dataset.en = paused ? "Play" : "Pause";
    toggle.dataset.es = paused ? "Reproducir" : "Pausar";
    toggle.textContent = document.documentElement.lang === "es" ? toggle.dataset.es : toggle.dataset.en;
    toggle.setAttribute("aria-label", paused ? "Play autoplay" : "Pause autoplay");
    toggle.hidden = reduced.matches;
  }
  function pause() { paused = true; renderToggle(); }
  previous.addEventListener("click", () => { pause(); turn(-1); });
  next.addEventListener("click", () => { pause(); turn(1); });
  toggle.addEventListener("click", () => { paused = !paused; renderToggle(); });
  track.addEventListener("pointerdown", () => { interacting = true; pause(); });
  window.addEventListener("pointerup", () => { interacting = false; });
  window.addEventListener("pointercancel", () => { interacting = false; });
  track.addEventListener("mouseenter", () => { hovering = true; });
  track.addEventListener("mouseleave", () => { hovering = false; });
  track.addEventListener("focusin", () => { focused = true; });
  track.addEventListener("focusout", e => { focused = track.contains(e.relatedTarget); });
  track.addEventListener("keydown", e => { if (e.target !== track || !["ArrowLeft","ArrowRight"].includes(e.key)) return; e.preventDefault(); pause(); turn(e.key === "ArrowRight" ? 1 : -1); });
  const onMotion = () => { if (reduced.matches) pause(); else renderToggle(); };
  if (reduced.addEventListener) reduced.addEventListener("change", onMotion); else reduced.addListener?.(onMotion);
  renderToggle();
  setInterval(() => {
    const r = track.getBoundingClientRect();
    if (paused || reduced.matches || interacting || hovering || focused || document.hidden || r.width === 0 || r.bottom <= 0 || r.top >= innerHeight) return;
    turn(1, true);
  }, 5200);
})();
