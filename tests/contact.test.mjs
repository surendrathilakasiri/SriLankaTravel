import test from 'node:test';
import assert from 'node:assert/strict';
import { createContactHandler } from '../lib/contact.js';
import { GET as inbox } from '../api/admin/contacts.js';
const body = { name: 'Test User', email: 'test@example.com', message: 'A sufficiently detailed inquiry.' };
const request = (data = body, headers = {}) => new Request('https://example.com/api/contact', { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(data) });
function setup(overrides = {}) {
  const saved = new Map();
  const store = {
    async read(_collection, id) { return saved.has(id) ? { record: saved.get(id) } : null; },
    async save(_collection, row) { saved.set(row.id, row); }
  };
  return { saved, handler: createContactHandler({ store, configured: () => true, rateLimit: () => true, notify: async () => false, ...overrides }) };
}
test('contact is durably saved even when optional email notification fails', async () => {
  const { saved, handler } = setup();
  assert.equal((await handler(request())).status, 200);
  assert.equal(saved.size, 1);
  assert.equal([...saved.values()][0].message, body.message);
});
test('storage failure never claims a successful submission', async () => {
  const { handler } = setup({ store: { save: async () => { throw Error('offline'); }, read: async () => null } });
  assert.equal((await handler(request())).status, 503);
});
test('retry of a submission does not duplicate records or notification', async () => {
  let notifications = 0;
  const { saved, handler } = setup({ notify: async () => { notifications++; } });
  const data = { ...body, submission_id: '8000000000000-12345678-1234-1234-1234-123456789abc' };
  assert.equal((await handler(request(data))).status, 200);
  assert.equal((await handler(request(data))).status, 200);
  assert.equal(saved.size, 1);
  assert.equal(notifications, 1);
  assert.equal((await handler(request({ ...data, message: 'A different sufficiently long message.' }))).status, 409);
});
test('native form redirects only after storage and remains on the same domain', async () => {
  const { saved, handler } = setup();
  const response = await handler(new Request('https://example.com/api/contact', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(body) }));
  assert.equal(response.status, 303);
  const redirect = new URL(response.headers.get('location'), 'https://example.com');
  assert.equal(redirect.pathname, '/contact.html');
  assert.equal(redirect.searchParams.get('sent'), '1');
  assert.equal(redirect.searchParams.get('ref'), [...saved.values()][0].id);
  assert.equal(saved.size, 1);
});
test('validation and cross-origin requests cannot write private storage', async () => {
  const { saved, handler } = setup();
  assert.equal((await handler(request({ ...body, email: 'invalid' }))).status, 400);
  assert.equal((await handler(request(body, { Origin: 'https://other.example' }))).status, 403);
  assert.equal(saved.size, 0);
});
test('contact inbox rejects unauthenticated readers and is never cacheable', async () => {
  const response = await inbox(new Request('https://example.com/api/admin/contacts'));
  assert.equal(response.status, 401);
  assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
});

test('booking details reach the private inbox and notification for JSON and native forms', async () => {
  for (const native of [false, true]) {
    let notified;
    const { saved, handler } = setup({ notify: async record => { notified = record; } });
    const data = { ...body, topic: 'Trip booking inquiry', travel_dates: 'July 2027, 10 days', travelers: '4', budget: 'USD 4,000 total', source: 'facebook' };
    const req = native ? new Request('https://example.com/api/contact', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(data) }) : request(data);
    assert.equal((await handler(req)).status, native ? 303 : 200);
    const record = [...saved.values()][0];
    assert.match(record.message, /Travel dates: July 2027, 10 days\nTravelers: 4\nBudget: USD 4,000 total/);
    assert.equal(record.source, 'facebook');
    assert.equal(notified.message, record.message);
  }
});
test('invalid trip details cannot reach storage', async () => {
  const { saved, handler } = setup();
  for (const details of [{ travelers: '0' }, { travelers: '101' }, { travelers: '1.5' }, { travel_dates: 'x'.repeat(121) }, { budget: 'USD\n100' }]) {
    assert.equal((await handler(request({ ...body, ...details }))).status, 400);
  }
  assert.equal(saved.size, 0);
});
test('changing trip details on a previously saved reference does not silently lose the change', async () => {
  const { handler } = setup();
  const data = { ...body, travelers: '2', submission_id: '8000000000000-12345678-1234-1234-1234-123456789abc' };
  assert.equal((await handler(request(data))).status, 200);
  assert.equal((await handler(request({ ...data, travelers: '4' }))).status, 409);
});


test('full quote itinerary is saved and notified with the same receipt reference', async () => {
  for (const native of [false, true]) {
    let notification;
    const { saved, handler } = setup({ notify: async record => { notification = record; } });
    const data = { ...body, topic: 'Personalized trip quote', travelers: '4', itinerary: 'Day 1 — Sigiriya\nVisit the gardens\nDay 2 — Ella\nScenic train', source: 'home-itinerary' };
    const req = native ? new Request('https://example.com/api/contact', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(data) }) : request(data);
    const response = await handler(req);
    assert.equal(response.status, native ? 303 : 200);
    const record = [...saved.values()][0];
    assert.ok(record.message.includes('Attached itinerary (planning draft)\n' + data.itinerary));
    assert.equal(notification.message, record.message);
    const reference = native ? new URL(response.headers.get('location'), 'https://example.com').searchParams.get('ref') : (await response.json()).id;
    assert.equal(reference, record.id);
  }
});
test('oversized itinerary is rejected and changes cannot reuse a saved reference', async () => {
  const { saved, handler } = setup();
  assert.equal((await handler(request({ ...body, itinerary: 'x'.repeat(16001) }))).status, 400);
  assert.equal(saved.size, 0);
  const data = { ...body, itinerary: 'Day 1: Sigiriya', submission_id: '8000000000000-12345678-1234-1234-1234-123456789abc' };
  assert.equal((await handler(request(data))).status, 200);
  assert.equal((await handler(request({ ...data, itinerary: 'Day 1: Galle' }))).status, 409);
});
