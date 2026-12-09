// Insert preview navigation only; no public app change when the release is disabled.
if (/^deploy-preview-[1-9]\d*--hugslinks-web-build\.netlify\.app$/.test(location.hostname)) {
  const previewLink = document.getElementById('hugs-hold-preview-link');
  if (previewLink instanceof HTMLTemplateElement) previewLink.replaceWith(previewLink.content.cloneNode(true));
}
