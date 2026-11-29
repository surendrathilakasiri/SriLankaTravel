(function (root) {
  'use strict';
  const PREFIX = 'slt-quote:';
  const MAX_PLAN = 16000;
  const clean = value => String(value ?? '').trim();
  const list = value => Array.isArray(value) ? value.map(clean).filter(Boolean) : [];
  function validate(draft) {
    if (!draft || draft.version !== 1) throw new Error('This trip draft is unavailable. Please choose your itinerary again.');
    const limits = { title: 120, route: 500, travel_dates: 120, travelers: 3, budget: 120, message: 4000, itinerary: MAX_PLAN };
    const result = { version: 1 };
    for (const [key, limit] of Object.entries(limits)) {
      if (typeof draft[key] !== 'string' || draft[key].length > limit) throw new Error('This itinerary is too long to attach. Please copy the relevant details into your inquiry.');
      result[key] = draft[key];
    }
    if (result.travelers && (!/^\d{1,3}$/.test(result.travelers) || +result.travelers < 1 || +result.travelers > 100)) throw new Error('Please check the traveler count before requesting a quote.');
    return result;
  }
  function create(trip = {}, itinerary = {}) {
    const title = clean(itinerary.title) || 'Your Sri Lanka itinerary';
    const route = list(trip.cities).join(' · ');
    const days = clean(trip.days);
    const month = clean(trip.month);
    const budget = clean(trip.budget);
    const preferences = [
      route && `Places: ${route}`, days && `Trip length: ${days} days`,
      clean(trip.arrival) && `Arrival: ${clean(trip.arrival)}`,
      clean(trip.pace) && `Pace: ${clean(trip.pace)}`,
      list(trip.interests).length && `Interests: ${list(trip.interests).join(', ')}`
    ].filter(Boolean);
    const lines = [title, 'Planning draft — availability, prices and arrangements need confirmation.', ...preferences, '', clean(itinerary.summary)];
    for (const day of Array.isArray(itinerary.days) ? itinerary.days : []) {
      lines.push('', `Day ${clean(day.day)} — ${clean(day.base)}`, ...list(day.transport), ...list(day.plan).map(item => `• ${item}`));
      if (day.food) lines.push(`Food: ${clean(day.food)}`);
    }
    if (list(itinerary.tips).length) lines.push('', 'Planning notes', ...list(itinerary.tips));
    return validate({
      version: 1, title, route,
      travel_dates: [month && month !== 'Not decided' ? `${month} (year to confirm)` : '', days && `${days} days`].filter(Boolean).join(', '),
      travelers: clean(trip.travelers),
      budget: budget && budget !== 'Not decided' ? `${budget} per person / day, excluding international flights` : '',
      message: 'Please prepare a personalized quote based on my attached itinerary. I would like to discuss accommodation, transport and activities.',
      itinerary: lines.filter(line => line !== false).join('\n')
    });
  }
  function link(draft, source, storage) {
    const safe = validate(draft);
    const params = new URLSearchParams({ source: clean(source) || 'trip-quote' });
    const id = root.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const serialized = JSON.stringify(safe);
    try {
      const target = storage === undefined ? root.sessionStorage : storage;
      target.setItem(PREFIX + id, serialized);
      if (target.getItem(PREFIX + id) !== serialized) throw new Error('Storage unavailable');
      params.set('draft', id);
      return `contact.html?${params}#contactForm`;
    } catch {
      // Fragments are not sent to the server; the handoff still works without storage.
      return `contact.html?${params}#trip=${encodeURIComponent(serialized)}`;
    }
  }
  function read(search, hash, storage) {
    const id = new URLSearchParams(search).get('draft');
    if (id && /^[\w-]{1,100}$/.test(id)) {
      const target = storage === undefined ? root.sessionStorage : storage;
      const value = target.getItem(PREFIX + id);
      if (!value || value.length > 100000) throw new Error('The attached trip is no longer available in this browser. Choose the trip again or describe it below.');
      return validate(JSON.parse(value));
    }
    if (hash.startsWith('#trip=')) {
      if (hash.length > 100000) throw new Error('This trip attachment is too large. Please describe your trip below.');
      return validate(JSON.parse(decodeURIComponent(hash.slice(6))));
    }
    return null;
  }
  function clear(search, storage) {
    const id = new URLSearchParams(search).get('draft');
    if (!id || !/^[\w-]{1,100}$/.test(id)) return;
    try { (storage === undefined ? root.sessionStorage : storage).removeItem(PREFIX + id); } catch { /* No storage is required to submit. */ }
  }
  root.TripInquiry = Object.freeze({ create, validate, link, read, clear, MAX_PLAN });
})(globalThis);
