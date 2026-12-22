/**
 * POST /api/send, every form on the site ends here.
 *
 * It sends the lead to the team, then, for a booking from the booking flow, a
 * confirmation to the visitor, through Resend. Who receives the lead is decided
 * here, never by the browser, and the browser cannot supply the wording of
 * either email. The confirmation is our own fixed text plus the checked ref,
 * date, time and setup: nothing typed into the form is repeated to an address
 * the form names.
 *
 * Needs RESEND_API_KEY in Vercel. Without it this answers 503, and the site falls
 * back to Web3Forms so a lead still reaches the team (with no customer email).
 */
import { canEmailCustomer, customerEmail, ownerEmail, mobileDigits } from './_email.js';
import { saveWebsiteBooking, storeReady, cleanBooking, SETUP_NAMES } from './_store.js';
import { SLOT_STARTS } from './_prices.js';

export const FROM = process.env.MAIL_FROM || 'YourSpace Jabalpur <bookings@yourspacejbp.com>';
const list = (value, fallback) => (value ?? fallback).split(',').map((s) => s.trim()).filter(Boolean);
export const TEAM_TO = () => list(process.env.NOTIFY_TO, 'tanishkofficial27@gmail.com');
export const TEAM_CC = () => list(process.env.NOTIFY_CC, 'badalakki11@gmail.com');

const ALLOWED_ORIGINS = new Set([
  'https://www.yourspacejbp.com',
  'https://yourspacejbp.com',
  'https://yourspace-sand.vercel.app',
]);

/**
 * Our own pages, and Vercel's preview deployments of this project. Previews are
 * named yourspace-<hash or git-branch>-akashs-projects-d49d3e08.vercel.app; the
 * team suffix matters, because anyone can name their own project yourspace-x.
 */
export const allowedOrigin = (origin) =>
  ALLOWED_ORIGINS.has(origin) || /^https:\/\/yourspace-[a-z0-9-]+-akashs-projects-d49d3e08\.vercel\.app$/.test(origin);

const MAX_BODY = 16_000;
const MAX_FIELDS = 30;
const MAX_VALUE = 2_000;

/* Envelope fields for the fallback service, or ones the browser may not choose.
   The payment ones only ever come from api/pay.js, after Razorpay has confirmed
   the money, or from this file: a browser must not be able to send an email
   that says "paid". Status and Payment are printed as the payment line of the
   team's email, so the browser can set neither. */
const IGNORED = /^(access_key|from_name|ccemail|replyto|subject|botcheck|_.*|Razorpay payment|Amount paid|Paid by|Paid|Status|Payment|Payment status)$/i;

/** What the team's email says about paying, from the checked booking. */
const PAYMENT_LINE = {
  online: 'Customer chose to pay online now. Not paid yet: a separate "Payment received" email follows once Razorpay confirms it.',
  later: 'After the call. Nothing paid.',
};

/** "Sat, 14 Nov, 2026" for a checked YYYY-MM-DD. */
const dayLabel = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', {
  weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
});

/** "7:00 PM" for minutes past midnight. */
function clock(minutes) {
  const h = Math.floor(minutes / 60) % 24, m = minutes % 60;
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

/**
 * The visitor's confirmation, built only from a checked booking: the ref,
 * date, time and setup, and the number we will call. No name, note or other
 * free text, so it cannot be used to send a stranger someone else's words.
 */
function confirmationFields(b) {
  const digits = mobileDigits(b.phone);
  return {
    'Booking ref': b.ref,
    Phone: digits ? `+91 ${digits}` : '',
    Email: b.email,
    'Date & time': `${dayLabel(b.date)}, from ${clock(SLOT_STARTS[b.slot])}`,
    Setup: SETUP_NAMES[b.setup],
    Payment: PAYMENT_LINE[b.pay] ?? PAYMENT_LINE.later,
  };
}

/* Best effort: this lives in one server instance, and resets when it does. */
const WINDOW_MS = 10 * 60_000;
const LIMIT_PER_WINDOW = 12;
const hits = new Map();

export function overLimit(key, now = Date.now()) {
  const recent = (hits.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5_000) hits.clear();
  return recent.length > LIMIT_PER_WINDOW;
}

const answer = (status, body) => Response.json(body, { status });
const oneLine = (value) => String(value ?? '').replace(/[\r\n]+/g, ' ').trim();

/** Keep only what is safe to treat as a booking field. */
export function cleanFields(body) {
  const fields = {};
  for (const [key, value] of Object.entries(body)) {
    if (IGNORED.test(key) || typeof value !== 'string' || !value.trim()) continue;
    if (Object.keys(fields).length >= MAX_FIELDS) break;
    fields[key.slice(0, 80)] = value.trim().slice(0, MAX_VALUE);
  }
  return fields;
}

export async function resend(apiKey, message, idempotencyKey) {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
    },
    body: JSON.stringify(message),
  });
  if (!res.ok) console.error('Resend refused an email', res.status, await res.text().catch(() => ''));
  return res.ok;
}

export async function POST(request) {
  if (!allowedOrigin(request.headers.get('origin') ?? '')) {
    return answer(403, { success: false, message: 'Not allowed.' });
  }

  const ip = (request.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown';
  if (overLimit(ip)) return answer(429, { success: false, message: 'Rate limit exceeded.' });

  const raw = await request.text();
  if (raw.length > MAX_BODY) return answer(413, { success: false, message: 'Too long.' });

  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return answer(400, { success: false, message: 'Not valid JSON.' });
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return answer(400, { success: false, message: 'Not valid JSON.' });
  }

  const fields = cleanFields(body);
  if (!fields.Name || !fields.Phone) {
    return answer(400, { success: false, message: 'A name and a phone number are needed.' });
  }

  /* A booking from the booking flow also carries `_booking`, the same booking
     as plain data. It is saved for the dashboard (/admin/) before any email is
     tried, so a booking is on the board even if the email service is down.
     A database problem never stops the email going out. */
  let record = null;
  if (typeof body._booking === 'string') {
    try { record = JSON.parse(body._booking.slice(0, 6_000)); } catch { record = null; }
  }
  const booking = cleanBooking(record);
  if (booking && storeReady()) {
    try {
      await saveWebsiteBooking(record);
    } catch (err) {
      console.error('Could not save the booking to the database', err);
    }
  }
  // how they mean to pay, in our words, from the checked booking only
  if (booking) fields.Payment = PAYMENT_LINE[booking.pay] ?? PAYMENT_LINE.later;

  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return answer(503, { success: false, message: 'Email is not set up yet.' });

  const subject = oneLine(body.subject).slice(0, 180) || `Enquiry from ${oneLine(fields.Name)}`;
  const safeRef = booking ? booking.ref
    : /^YS-[A-Z0-9]{6}$/.test(fields['Booking ref'] ?? '') ? fields['Booking ref'] : '';
  const onceKey = (who) => (safeRef ? `${safeRef}-${who}` : undefined);
  const canReply = /^[^@\s,;<>]+@[^@\s,;<>]+\.[^@\s,;<>]+$/.test(fields.Email ?? '');

  const lead = ownerEmail(fields, subject);
  const delivered = await resend(apiKey, {
    from: FROM,
    to: TEAM_TO(),
    cc: TEAM_CC(),
    subject,
    html: lead.html,
    text: lead.text,
    ...(canReply ? { reply_to: fields.Email } : {}),
  }, onceKey('team'));

  // The site falls back to its second route on a 502, so the lead is not lost.
  if (!delivered) return answer(502, { success: false, message: 'The email service refused it.' });

  // only a checked booking gets a confirmation, and only our own wording
  let customer = 'none';
  const mine = booking ? confirmationFields(booking) : null;
  if (mine && canEmailCustomer(mine)) {
    const note = customerEmail(mine, `Booking ${booking.ref}`);
    const sent = await resend(apiKey, {
      from: FROM,
      to: [mine.Email],
      subject: note.subject,
      html: note.html,
      text: note.text,
      reply_to: TEAM_TO()[0],
    }, onceKey('customer'));
    customer = sent ? 'sent' : 'failed';
  }

  return answer(200, { success: true, customer });
}
