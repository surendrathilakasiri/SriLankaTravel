import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
const context = vm.createContext({ URLSearchParams, Date, Math });
vm.runInContext(await readFile(new URL('../assets/js/trip-inquiry.js', import.meta.url), 'utf8'), context);
const flow = context.TripInquiry;
const trip = { cities: ['Sigiriya', 'Ella'], days: '10', month: 'August', travelers: '4', budget: 'Comfort: USD 80–160', arrival: 'Colombo airport (CMB)', pace: 'Relaxed', interests: ['Culture', 'Food'] };
const itinerary = { title: 'A family journey', summary: 'Culture and hill country', days: [{ day: 1, base: 'Sigiriya', transport: ['Private transfer'], plan: ['Visit the gardens'], food: 'Rice and curry' }], tips: ['Leave room for travel days.'] };
function memory() { const data = new Map(); return { setItem: (key, value) => data.set(key, value), getItem: key => data.get(key) ?? null, removeItem: key => data.delete(key) }; }
const blocked = { setItem() { throw Error('blocked'); }, getItem() { throw Error('blocked'); } };
test('quote handoff preserves day-by-day plan and unambiguous daily budget', () => {
 const draft = flow.create(trip, itinerary);
 assert.equal(draft.travelers, '4');
 assert.equal(draft.travel_dates, 'August (year to confirm), 10 days');
 assert.equal(draft.budget, 'Comfort: USD 80–160 per person / day, excluding international flights');
 for (const text of ['Sigiriya', 'Ella', 'Colombo airport', 'Relaxed', 'Culture, Food', 'Day 1', 'Private transfer', 'Visit the gardens', 'Rice and curry', 'Leave room']) assert.ok(draft.itinerary.includes(text), text);
});
test('session handoff keeps itinerary out of the request URL and remains available until submitted', () => {
 const storage = memory();
 const draft = flow.create(trip, itinerary);
 const url = new URL(flow.link(draft, 'home-itinerary', storage), 'https://example.com/');
 assert.equal(url.hash, '#contactForm');
 assert.equal(url.searchParams.get('message'), null);
 assert.equal(url.href.includes('Sigiriya'), false);
 assert.equal(JSON.stringify(flow.read(url.search, url.hash, storage)), JSON.stringify(draft));
 assert.equal(flow.read(url.search, url.hash, storage).itinerary, draft.itinerary);
 flow.clear(url.search, storage);
 assert.throws(() => flow.read(url.search, url.hash, storage), /no longer available/);
});
test('blocked storage falls back to a fragment without losing trip details', () => {
 const draft = flow.create(trip, itinerary);
 const url = new URL(flow.link(draft, 'my-trips', blocked), 'https://example.com/');
 assert.equal(url.search, '?source=my-trips');
 assert.ok(url.hash.startsWith('#trip='));
 assert.equal(JSON.stringify(flow.read(url.search, url.hash, blocked)), JSON.stringify(draft));
});
test('old saved trips without optional preferences still create a valid quote', () => {
 const draft = flow.create({ cities: ['Galle'], days: 7 }, { title: 'Coastal trip' });
 assert.equal(draft.travelers, ''); assert.equal(draft.budget, ''); assert.equal(draft.travel_dates, '7 days');
 assert.equal(draft.itinerary.includes('undefined'), false);
});
test('invalid and oversized attachments fail explicitly instead of silently losing data', () => {
 assert.throws(() => flow.create(trip, {...itinerary, summary: 'x'.repeat(16001)}), /too long/);
 const draft = flow.create(trip, itinerary);
 assert.throws(() => flow.validate({...draft, travelers:'101'}), /traveler count/);
 assert.throws(() => flow.validate({...draft, version:2}), /unavailable/);
 assert.throws(() => flow.read('', '#trip=%broken', blocked));
 assert.equal(flow.read('', '#contactForm', blocked), null);
});
