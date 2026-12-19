'use strict';

// Keep the complete message available to assistive technology as the visible copy types.
function typeCardMessage(...paragraphs) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {};
  const segmenter = typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter(document.documentElement.lang || undefined, { granularity: 'grapheme' })
    : null;
  const lines = paragraphs.filter(node => node && !node.hidden && node.textContent.trim()).map(node => {
    const text = node.textContent;
    const chars = segmenter ? Array.from(segmenter.segment(text), part => part.segment) : Array.from(text);
    const layers = document.createElement('span');
    const original = document.createElement('span');
    const visible = document.createElement('span');
    layers.style.display = 'grid';
    original.style.gridArea = visible.style.gridArea = '1 / 1';
    original.style.opacity = '0';
    original.textContent = text;
    visible.setAttribute('aria-hidden', 'true');
    layers.append(original, visible);
    node.replaceChildren(layers);
    return { node, chars, layers, original, visible };
  });

  let timer;
  let line = 0;
  let index = 0;
  function finish() {
    window.clearTimeout(timer);
    for (const { node, layers, original } of lines) {
      if (layers.parentNode === node) node.replaceChildren(original.textContent);
    }
  }

  function typeNext() {
    const { chars, node, layers, visible } = lines[line];
    if (!node.isConnected || layers.parentNode !== node) {
      finish();
      return;
    }
    const char = chars[index++];
    visible.textContent += char;
    const delay = /[.!?…]/u.test(char) ? 220 : /[,;:]/u.test(char) ? 140 : 58;
    if (index === chars.length) {
      line++;
      index = 0;
      if (line === lines.length) {
        finish();
        return;
      }
    }
    timer = window.setTimeout(typeNext, delay);
  }

  if (lines.length) timer = window.setTimeout(typeNext, 220);
  return finish;
}

// These ready-made viewers already expose page changes through their hidden attributes.
function connectCardMessagePages() {
  const story = document.getElementById('story');
  if (!story) return;
  let activePage;
  let finish = () => {};
  const pages = story.querySelectorAll('.story-page');
  function sync() {
    const page = story.hidden ? null : Array.from(pages).find(panel => !panel.hidden);
    if (activePage === page) return;
    activePage = page;
    finish();
    if (!page) return;

    const note = page.querySelector('.approved-personal #inside');
    if (note) {
      const text = note.textContent.trim();
      note.hidden = !text || text === page.querySelector('#wish')?.textContent.trim();
    }
    finish = typeCardMessage(...page.querySelectorAll('#wish, #penguin-personal-note, #inside'));
  }
  const observer = new MutationObserver(sync);
  for (const panel of [story, ...pages]) {
    observer.observe(panel, { attributes: true, attributeFilter: ['hidden'] });
  }
  sync();
}
connectCardMessagePages();
