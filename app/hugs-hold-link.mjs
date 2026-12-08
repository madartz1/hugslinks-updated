// Preview navigation only. Keep the published card experience unchanged until launch is approved.
if (/^deploy-preview-[1-9]\d*--hugslinks-web-build\.netlify\.app$/.test(location.hostname)) {
  document.querySelector('[data-hugs-hold-preview-link]')?.removeAttribute('hidden');
}
