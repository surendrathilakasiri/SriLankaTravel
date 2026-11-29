(function () {
  const form = document.getElementById('contactForm');
  if (!form) return;
  const status = document.getElementById('formStatus');
  const params = new URLSearchParams(location.search);
  const initialSearch = location.search;
  const message = document.getElementById('message');
  const attachment = document.getElementById('quoteAttachment');
  const itinerary = document.getElementById('attachedItinerary');
  const receipt = document.getElementById('inquiryReceipt');
  const source = params.get('source') || 'contact-page';
  let sending = false;
  for (const field of ['name', 'email', 'topic', 'message']) {
    const value = params.get(field);
    if (value) form.elements.namedItem(field).value = value;
  }
  form.elements.namedItem('source').value = source;
  try {
    const draft = TripInquiry.read(location.search, location.hash);
    if (draft && params.get('sent') !== '1') {
      attachment.hidden = false;
      document.getElementById('quoteDraftTitle').textContent = draft.title;
      document.getElementById('quoteDraftRoute').textContent = draft.route;
      for (const field of ['travel_dates', 'travelers', 'budget', 'message', 'itinerary']) form.elements.namedItem(field).value = draft[field];
      form.elements.namedItem('topic').value = 'Personalized trip quote';
      if (location.hash.startsWith('#trip=')) form.scrollIntoView({ block: 'start' });
    }
  } catch (error) {
    const warning = document.getElementById('quoteDraftError');
    warning.hidden = false;
    warning.textContent = error instanceof Error ? error.message : 'The attached trip could not be loaded. Please describe your plans below.';
  }
  function newId() {
    form.elements.namedItem('submission_id').value = crypto.randomUUID ? `${9999999999999 - Date.now()}-${crypto.randomUUID()}` : '';
  }
  function showReceipt(id) {
    receipt.hidden = false;
    form.hidden = true;
    const valid = /^\d{13}-[a-f0-9-]{36}$/.test(id || '');
    document.getElementById('receiptReferenceWrap').hidden = !valid;
    document.getElementById('receiptReference').textContent = valid ? id : '';
    receipt.focus({ preventScroll: true });
    receipt.scrollIntoView({ block: 'center' });
  }
  newId();
  if (params.get('sent') === '1') showReceipt(params.get('ref'));
  document.getElementById('removeQuoteDraft').addEventListener('click', () => {
    itinerary.value = '';
    attachment.hidden = true;
    TripInquiry.clear(initialSearch);
    message.value = message.value.replace('my attached itinerary', 'my trip');
    history.replaceState(null, '', `contact.html?${new URLSearchParams({source})}#contactForm`);
    message.focus();
  });
  document.getElementById('newInquiry').addEventListener('click', () => {
    receipt.hidden = true;
    form.hidden = false;
    form.reset();
    itinerary.value = '';
    attachment.hidden = true;
    newId();
    status.textContent = '';
    form.elements.namedItem('source').value = 'contact-page';
    history.replaceState(null, '', 'contact.html#contactForm');
    form.elements.namedItem('name').focus();
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (sending || !form.reportValidity()) return;
    const button = form.querySelector('button[type="submit"]');
    sending = true;
    button.disabled = true;
    button.textContent = 'Sending your request…';
    status.style.color = '#334155';
    status.textContent = 'Saving your inquiry…';
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000);
    try {
      const response = await fetch('/api/contact', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.fromEntries(new FormData(form))), signal: controller.signal
      });
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error(data.error || 'Please try again shortly.');
      TripInquiry.clear(initialSearch);
      form.reset();
      itinerary.value = '';
      attachment.hidden = true;
      newId();
      const receiptParams = new URLSearchParams({sent:'1'});
      if (/^\d{13}-[a-f0-9-]{36}$/.test(data.id || '')) receiptParams.set('ref', data.id);
      history.replaceState(null, '', `contact.html?${receiptParams}`);
      showReceipt(data.id);
      window.trackEvent?.('quote_inquiry_received', {source});
    } catch (error) {
      status.style.color = '#b00020';
      status.textContent = error.name === 'AbortError'
        ? 'We could not confirm receipt yet. Your details are still here; please retry.'
        : (error.message || 'Please retry or contact us on WhatsApp.');
    } finally {
      clearTimeout(timeout);
      sending = false;
      button.disabled = false;
      button.textContent = 'Request my trip quote';
    }
  });
})();
