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

window.hugsTrackGuestOpen = (envelope, request, token) => {
  const notice = document.createElement('p');
  notice.textContent = 'Opening the envelope lets the sender know this card link was opened.';
  notice.className = 'notice';
  envelope.after(notice);
  envelope.addEventListener('click', () => {
    notice.remove();
    request({ action: 'record-open', token }).catch(() => {});
  }, { once: true });
};

window.hugsShowSentCardStatus = (envelope, request, token, data) => {
  const panel = document.createElement('aside');
  panel.className = 'notice';
  panel.setAttribute('aria-label', 'Card delivery status');
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  const update = result => {
    const opened = result.openedAt && new Date(result.openedAt);
    const opening = opened && Number.isFinite(opened.getTime())
      ? 'Card link opened on ' + opened.toLocaleString() + '.'
      : 'No card opens recorded yet.';
    const email = result.emailAccepted ? 'Email accepted for delivery. ' : '';
    status.textContent = email + opening;
  };
  update(data);
  const refresh = document.createElement('button');
  refresh.type = 'button';
  refresh.textContent = 'Refresh status';
  refresh.addEventListener('click', async () => {
    refresh.disabled = true;
    try {
      update(await request({ action: 'open-sent', token }));
    } catch {
      status.textContent = 'Could not refresh delivery status. Try again.';
    } finally {
      refresh.disabled = false;
    }
  });
  const share = document.createElement('input');
  share.type = 'url';
  share.readOnly = true;
  share.value = data.shareLink;
  share.setAttribute('aria-label', 'Private card link to share with the recipient');
  const label = document.createElement('label');
  label.textContent = 'Private card link to share';
  label.append(share);
  const copy = document.createElement('button');
  copy.type = 'button';
  copy.textContent = 'Copy card link';
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(share.value);
      copy.textContent = 'Link copied';
    } catch {
      share.focus();
      share.select();
    }
  });
  panel.append(status, refresh, label, copy);
  envelope.before(panel);
};
