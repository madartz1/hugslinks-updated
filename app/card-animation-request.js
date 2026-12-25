import { animationRequestUrl } from './card-animation-policy.mjs';

const params = new URLSearchParams(location.search);
if (params.get('type') === 'animate-ready-card') {
  const cardId = params.get('card');
  const region = document.getElementById('animation-request');
  const status = document.getElementById('animation-request-status');
  const submit = document.getElementById('request-submit');
  region.hidden = false;
  // An invalid or unavailable card must not silently become an unrelated commission.
  submit.disabled = true;
  status.textContent = 'Loading your selected card…';
  try {
    const response = await fetch('/api/card-catalog', { headers: { Accept: 'application/json' } });
    if (!response.ok) throw Error('catalog');
    const data = await response.json();
    if (!data.ok || !Array.isArray(data.cards)) throw Error('catalog');
    const card = data.cards.find(item => item.id === cardId && item.animationUpgrade?.mode === 'request-quote');
    if (!card || card.animationUpgrade.requestUrl !== animationRequestUrl(cardId)) throw Error('card');
    const spanish = document.documentElement.lang === 'es';
    document.getElementById('animation-card-id').value = card.id;
    document.getElementById('animation-card-title').value = card.title;
    document.getElementById('animation-price-mode').value = 'Paid animation upgrade; extra price and timing require customer approval before checkout';
    const link = document.getElementById('animation-card-preview');
    if (!/^\/(?![\/\\])/.test(card.previewUrl)) throw Error('route');
    link.href = card.previewUrl;
    link.textContent = card.title;
    link.hidden = false;
    document.querySelector('[name="card_format"][value="Animated card"]').checked = true;
    document.getElementById('occasion').value = 'Another theme';
    const message = document.getElementById('contactMessage');
    if (!message.value) message.value = spanish
      ? 'Quiero una animación para la tarjeta «' + card.title + '» (' + card.id + ').\n\nMovimiento que me gustaría: \n\nConfirmen el precio adicional y el plazo antes de pagar.'
      : 'Please animate the HUGSLinks card “' + card.title + '” (' + card.id + ').\n\nMovement I would like: \n\nPlease confirm the extra price and delivery time before payment.';
    status.textContent = spanish
      ? 'Solicita una mejora animada de pago para esta tarjeta. Recibirás el precio adicional y el plazo para aprobarlos antes del pago. Esta solicitud no compra ni envía una tarjeta.'
      : 'Request a paid animation upgrade for this card. You will receive the extra price and delivery time for approval before payment. This request does not purchase or send a card.';
    submit.disabled = false;
  } catch {
    status.textContent = 'We could not load an eligible card. Return to the card shop and choose Request animation again.';
  }
}
