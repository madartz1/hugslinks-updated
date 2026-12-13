(() => {
  const panels = [...document.querySelectorAll('[data-panel]')];
  const controls = document.querySelector('[data-controls]');
  const note = document.querySelector('[data-note-form]');
  if (panels.length !== 3 || !controls) return;
  const back = controls.querySelector('[data-back]');
  const next = controls.querySelector('[data-next]');
  const progress = controls.querySelector('[data-progress]');
  const labels = ['Cover', 'Inside', 'Final page'];
  const actions = ['Open This HUG', 'Read the Final Page', 'Replay'];
  let current = 0;
  function show(index, focus = false) {
    current = index;
    panels.forEach((panel, i) => { panel.hidden = i !== current; });
    back.disabled = current === 0;
    progress.textContent = `${current + 1} of 3 · ${labels[current]}`;
    next.textContent = actions[current];
    if (focus) panels[current].querySelector('h2').focus({preventScroll: true});
  }
  next.addEventListener('click', () => show((current + 1) % panels.length, true));
  back.addEventListener('click', () => { if (current > 0) show(current - 1, true); });
  if (note) note.hidden = false;
  show(0);
  controls.hidden = false;
})();
