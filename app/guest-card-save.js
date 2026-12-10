'use strict';

window.hugsOfferGuestSave = (collection, token) => {
  const controls = document.getElementById('final-mission');
  if (!controls) return;
  const link = document.createElement('a');
  link.href = '/app/#account';
  link.textContent = 'Save to My Cards';
  link.addEventListener('click', event => {
    try {
      sessionStorage.setItem('hugs-pending-traditional', JSON.stringify({ collection, token }));
    } catch {
      event.preventDefault();
      const status = document.createElement('p');
      status.setAttribute('role', 'status');
      status.textContent = 'This browser could not save the card. You can reopen it from its private link.';
      link.replaceWith(status);
    }
  });
  controls.prepend(link);
};
