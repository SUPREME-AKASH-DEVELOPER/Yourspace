import { test, expect } from '@playwright/test';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { POST } from '../api/pay.js';
import { priceBooking, DECOR_PRICES, ADDON_PRICES, DECOR_SLOTS, DECOR_NAMES, ADDON_NAMES } from '../api/_prices.js';
import * as store from '../api/_store.js';
import { quote, setups, slots, addonGroups, decorAvailable, fitsBeforeClose, MAX_GUESTS, requiredRules } from '../src/data/booking';

/**
 * Every case below is about price, not about when the decorator works. So they
 * all book a day well ahead, with the house rules ticked: the notice rule and
 * the rules checklist have their own tests in decoration.spec.ts.
 */
const SOON = new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10);
const AHEAD = {
  // worked out from today, not written down: the server checks the notice
  // against its own clock, so a fixed date would quietly expire
  date: SOON,
  now: { iso: new Date().toISOString().slice(0, 10), minutes: 10 * 60 },
  agreed: requiredRules(),
};

/* These call the server code directly. Razorpay and Resend are stubbed: nobody is charged or emailed. */

test.skip(({ browserName, isMobile }) => browserName !== 'chromium' || isMobile, 'no browser involved');

/** decorations.ts imports photographs, so its prices are read from the source. */
const SITE_DECOR = Object.fromEntries(
  [...readFileSync(new URL('../src/data/decorations.ts', import.meta.url), 'utf8')
    .matchAll(/id: '([\w-]+)',\s*\n\s*name: '([^']+)',\s*\n\s*price: (\d+|null)/g)]
    .map(([, id, name, price]) => [id, { name, price: price === 'null' ? null : Number(price) }]),
);

test.describe('what the server charges', () => {
  test('every decoration and add-on is priced the same on the server as on the site', () => {
    expect(Object.keys(SITE_DECOR).sort()).toEqual(Object.keys(DECOR_PRICES).sort());
    for (const [id, d] of Object.entries(SITE_DECOR)) expect(DECOR_PRICES[id], id).toBe(d.price);
    const siteAddons = Object.fromEntries(addonGroups.flatMap((g) => g.options.map((o) => [o.id, o.price])));
    expect(ADDON_PRICES).toEqual(siteAddons);
  });

  test('the saved names of every decoration and add-on are the same on the server as on the site', () => {
    expect(DECOR_NAMES).toEqual(Object.fromEntries(Object.entries(SITE_DECOR).map(([id, d]) => [id, d.name])));
    expect(ADDON_NAMES).toEqual(Object.fromEntries(addonGroups.flatMap((g) => g.options.map((o) => [o.id, o.name]))));
  });

  test('decoration is offered from 2:30 PM up to the 10:30 PM slot, the same on both sides', () => {
    expect(slots.filter((x) => decorAvailable(x.id)).map((x) => x.id)).toEqual(DECOR_SLOTS);
    for (const x of slots) {
      const [h, m, ap] = x.start.split(/[: ]/);
      const mins = (Number(h) % 12 + (ap === 'PM' ? 12 : 0)) * 60 + Number(m);
      expect(decorAvailable(x.id), x.start).toBe(mins >= 14 * 60 + 30 && mins <= 22 * 60 + 30);
    }
    expect(decorAvailable('s1'), 'not the first slot').toBe(false);
    expect(decorAvailable('s2'), 'not the second slot').toBe(false);
  });

  test('every booking the site can take online costs the same on the server', () => {
    const decorIds = Object.keys(SITE_DECOR);
    const addonSets: string[][] = [[], ...addonGroups.flatMap((g) => g.options.map((o) => [o.id])),
      ['bouquet-s', 'cake-chocolate'], ['bouquet-l', 'photo-15']];
    let checked = 0;
    for (const s of setups) {
      for (let guests = 1; guests <= MAX_GUESTS; guests++) {
        for (const slot of slots.map((x) => x.id)) {
          // the page sends a decoration only for a time that can have one
          const decorChoices = s.hasDecor && decorAvailable(slot) ? decorIds : [''];
          for (const decor of decorChoices) {
            for (const addons of s.hasAddons ? addonSets : [[]]) {
              const d = decor ? SITE_DECOR[decor] : null;
              const q = quote({ setup: s.id, guests, decor: d, addons });
              // the page refuses a setup that would run past midnight (a 3-hour movie at 10:30 PM)
              const payableOnSite = !q.blocked && q.unpriced.length === 0 && q.total > 0 && fitsBeforeClose(slot, s.id);
              const server = priceBooking({ setup: s.id, guests, slot, decor, addons, ...AHEAD, ...AHEAD });
              const label = `${s.id} × ${guests} ${slot} ${decor} ${addons.join(',')}`;
              if (payableOnSite) expect(server.amount, label).toBe(q.total);
              else expect(server.amount, label).toBeNull();
              checked++;
            }
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(100);
  });

  test('cannot be talked into a lower price', () => {
    expect(priceBooking({ setup: 'date', guests: 2, slot: 's4', decor: 'royal', addons: [], ...AHEAD }).amount).toBe(6500);
    expect(priceBooking({ setup: 'date', guests: 2, slot: 's4', decor: '', addons: [], ...AHEAD }).amount, 'decorated time needs one').toBeNull();
    expect(priceBooking({ setup: 'date', guests: 2, slot: 's1', decor: 'royal', addons: [], ...AHEAD }).amount, 'no decorator at noon').toBeNull();
    expect(priceBooking({ setup: 'date', guests: 2, slot: 's1', decor: '', addons: [], ...AHEAD }).amount).toBe(1500);
    expect(priceBooking({ setup: 'movie', guests: 2, slot: 's7', decor: '', addons: [], ...AHEAD }).amount, 'a 3-hour movie at 10:30 PM').toBeNull();
    expect(priceBooking({ setup: 'date', guests: 2, slot: 's4', decor: 'nothing', addons: [], ...AHEAD }).amount).toBeNull();
    expect(priceBooking({ setup: 'date', guests: 2, slot: 's4', decor: 'royal', addons: ['bouquet-s', 'bouquet-l'], ...AHEAD }).amount).toBeNull();
    expect(priceBooking({ setup: 'watch', guests: 2, ...AHEAD }).amount).toBeNull();
    expect(priceBooking({ setup: 'movie', guests: 0, ...AHEAD }).amount).toBeNull();
    expect(priceBooking({ setup: 'movie', guests: 2.5, ...AHEAD }).amount).toBeNull();
    expect(priceBooking({ setup: '__proto__', guests: 2, ...AHEAD }).amount).toBeNull();
    expect(priceBooking({ setup: 'date', guests: 2, slot: 's4', decor: 'toString', ...AHEAD }).amount).toBeNull();
  });
});

test.describe('the payment function', () => {
  test.describe.configure({ mode: 'serial' });

  const SECRET = 'test_secret_abc';
  const realFetch = globalThis.fetch;
  let razorpay: { url: string; body: any }[] = [];
  let emails: any[] = [];
  let paymentStatus = 'captured';
  let paidAmount = 650000;

  /** The booking as /api/send saved it: Royal decoration, ₹6,500. */
  const saved = { ref: 'YS-ABC234', date: AHEAD.date, slot: 's4', setup: 'date', guests: 2, name: 'Riya Sharma',
    phone: '9876543210', email: 'riya@example.com', decor: 'Royal', addons: [], total: '₹6,500', pay: 'online' };

  test.beforeAll(() => { process.env.YS_STORE = 'memory'; });
  test.afterAll(() => { delete process.env.YS_STORE; store._resetMemory(); });

  test.beforeEach(async () => {
    razorpay = []; emails = []; paymentStatus = 'captured'; paidAmount = 650000;
    store._resetMemory();
    await store.saveWebsiteBooking(saved);
    process.env.RAZORPAY_KEY_ID = 'rzp_live_TESTKEY';
    process.env.RAZORPAY_KEY_SECRET = SECRET;
    process.env.RESEND_API_KEY = 'test-key';
    globalThis.fetch = (async (url: string, init: RequestInit = {}) => {
      const u = String(url);
      const body = init.body ? JSON.parse(String(init.body)) : null;
      if (u.startsWith('https://api.resend.com')) { emails.push(body); return Response.json({ id: 'e' }); }
      razorpay.push({ url: u, body });
      if (u.endsWith('/orders') && init.method === 'POST') return Response.json({ id: 'order_ABC', ...body });
      if (u.includes('/orders/order_ABC')) {
        return Response.json({ id: 'order_ABC', amount: 650000, currency: 'INR', receipt: 'YS-ABC234',
          notes: { booking_ref: 'YS-ABC234', name: 'Riya Sharma', phone: '9876543210', email: 'riya@example.com' } });
      }
      if (u.endsWith('/payments/pay_XYZ/capture')) {
        paymentStatus = 'captured';
        return Response.json({ id: 'pay_XYZ', order_id: 'order_ABC', amount: body.amount, currency: 'INR', status: 'captured' });
      }
      if (u.includes('/payments/pay_XYZ')) return Response.json({ id: 'pay_XYZ', order_id: 'order_ABC', amount: paidAmount, currency: 'INR', status: paymentStatus, method: 'upi' });
      return new Response('{}', { status: 404 });
    }) as typeof fetch;
  });
  test.afterEach(() => {
    globalThis.fetch = realFetch;
    delete process.env.RAZORPAY_KEY_ID; delete process.env.RAZORPAY_KEY_SECRET; delete process.env.RESEND_API_KEY;
  });

  const call = (body: unknown, origin = 'https://www.yourspacejbp.com') => POST(new Request('https://www.yourspacejbp.com/api/pay', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin, 'x-forwarded-for': crypto.randomUUID() },
    body: JSON.stringify(body),
  }));
  const sign = (o: string, p: string) => createHmac('sha256', SECRET).update(`${o}|${p}`).digest('hex');
  const order = { step: 'order', ref: 'YS-ABC234', name: 'Riya Sharma', phone: '9876543210', email: 'riya@example.com',
    setup: 'date', guests: 2, slot: 's4', decor: 'royal', addons: [], expected: 1,
    date: AHEAD.date, agreed: AHEAD.agreed };

  test('opens an order for the server price, whatever the page says', async () => {
    const res = await call(order);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true, key: 'rzp_live_TESTKEY', order_id: 'order_ABC', amount: 6500 });
    expect(razorpay[0].body).toMatchObject({ amount: 650000, currency: 'INR', receipt: 'YS-ABC234' });
    expect(razorpay[0].body.notes).toMatchObject({ booking_ref: 'YS-ABC234', phone: '9876543210' });
  });

  test('prices the saved booking, not what the paying page describes', async () => {
    const res = await call({ ...order, setup: 'movie', decor: '', guests: 1, slot: 's1', addons: [] });
    expect(res.status).toBe(200);
    expect((await res.json()).amount).toBe(6500);
    expect(razorpay[0].body.amount).toBe(650000);
  });

  test('refuses a booking that is not saved, already paid or cancelled', async () => {
    expect((await call({ ...order, ref: 'YS-ZZZZZZ' })).status).toBe(404);
    await store.markPaid('YS-ABC234', 'pay_OLD', 6500);
    expect((await call(order)).status).toBe(409);
    await store.saveWebsiteBooking({ ...saved, ref: 'YS-CANCEL' });
    await store.updateBooking('YS-CANCEL', { status: 'cancelled' });
    expect((await call({ ...order, ref: 'YS-CANCEL' })).status).toBe(409);
    expect(razorpay).toHaveLength(0);
  });

  test('refuses a booking that cannot be paid online, and other sites', async () => {
    await store.saveWebsiteBooking({ ...saved, ref: 'YS-WATCH2', setup: 'watch', slot: 's1', decor: '' });
    expect((await call({ ...order, ref: 'YS-WATCH2' })).status).toBe(400);
    expect((await call({ ...order, ref: 'nope' })).status).toBe(400);
    expect((await call(order, 'https://evil.example')).status).toBe(403);
    expect(razorpay).toHaveLength(0);
  });

  test('without keys it says so, and charges nothing', async () => {
    delete process.env.RAZORPAY_KEY_SECRET;
    expect((await call(order)).status).toBe(503);
    expect(razorpay).toHaveLength(0);
  });

  test('a forged signature is refused, and nobody is told it was paid', async () => {
    const res = await call({ step: 'verify', order_id: 'order_ABC', payment_id: 'pay_XYZ', signature: 'f'.repeat(64) });
    expect(res.status).toBe(400);
    expect(emails).toHaveLength(0);
  });

  test('a real payment is checked with Razorpay, then the team and customer hear', async () => {
    const res = await call({ step: 'verify', order_id: 'order_ABC', payment_id: 'pay_XYZ', signature: sign('order_ABC', 'pay_XYZ') });
    expect(await res.json()).toEqual({ success: true, ref: 'YS-ABC234', amount: 6500, payment_id: 'pay_XYZ' });
    expect(emails).toHaveLength(2);
    expect(emails[0].subject).toBe('Payment received, YS-ABC234 · ₹6,500');
    expect(emails[0].html).toContain('verified with Razorpay');
    expect(emails[1].to).toEqual(['riya@example.com']);
    expect(emails[1].subject).toContain('Payment received');
    expect(emails[1].html).toContain('₹6,500');
  });

  test('a payment for less than its order is not called paid', async () => {
    paidAmount = 45000;
    const res = await call({ step: 'verify', order_id: 'order_ABC', payment_id: 'pay_XYZ', signature: sign('order_ABC', 'pay_XYZ') });
    expect(res.status).toBe(400);
    expect(emails).toHaveLength(0);
    expect((await store.readOne('YS-ABC234')).paid).toBeNull();
  });

  test('an authorised payment is captured before it is called paid', async () => {
    paymentStatus = 'authorized';
    const res = await call({ step: 'verify', order_id: 'order_ABC', payment_id: 'pay_XYZ', signature: sign('order_ABC', 'pay_XYZ') });
    expect(res.status).toBe(200);
    expect(razorpay.find((r) => r.url.endsWith('/capture'))?.body).toEqual({ amount: 650000, currency: 'INR' });
    expect((await store.readOne('YS-ABC234')).paid).toMatchObject({ paymentId: 'pay_XYZ', amount: 6500 });
  });

  test('a recorded payment is never overwritten', async () => {
    await store.markPaid('YS-ABC234', 'pay_FIRST', 6500);
    const res = await call({ step: 'verify', order_id: 'order_ABC', payment_id: 'pay_XYZ', signature: sign('order_ABC', 'pay_XYZ') });
    expect(res.status).toBe(200);
    expect((await store.readOne('YS-ABC234')).paid.paymentId).toBe('pay_FIRST');
    expect(emails[0].html).toContain('already paid');
  });

  test('a payment that failed at Razorpay is not called paid', async () => {
    paymentStatus = 'failed';
    const res = await call({ step: 'verify', order_id: 'order_ABC', payment_id: 'pay_XYZ', signature: sign('order_ABC', 'pay_XYZ') });
    expect(res.status).toBe(400);
    expect(emails).toHaveLength(0);
  });
});
