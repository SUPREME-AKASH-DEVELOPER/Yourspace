/**
 * The single source of truth for what a booking costs.
 *
 * The booking flow AND the marketing pages (tickets, home, room, FAQ) all read
 * this file, so a price can never be right in one place and wrong in another.
 * `quote()` at the bottom is the only function that adds anything up.
 *
 * WHERE THESE NUMBERS COME FROM
 *   The owner's walkthrough of the booking flow (recorded, Nov 2026).
 *   Anything that walkthrough left open is `null` here, and the site says
 *   "confirmed on call" for it instead of guessing. Search for TODO(owner).
 *
 * A `null` price is deliberate, not a bug: it means "we have not been told".
 * Online payment is switched off for any booking that contains one.
 */

export type ArtKey = 'heart' | 'screen' | 'mic' | 'ring' | 'flame' | 'stage';

/* ------------------------------------------------------------------ */
/*  The room                                                           */
/* ------------------------------------------------------------------ */

/**
 * The seats, as they physically are (Tanishk, Nov): five recliners in the back
 * row and two bean bags in front of them, nearer the screen. Seven in all.
 * The picker, the room drawings and the booking summary all read this, so the
 * site can never suggest seven recliners.
 */
export const SEATING = { recliners: 5, beanBags: 2 } as const;

/** Nobody books more than this online, whatever the setup, one person per seat. */
export const MAX_GUESTS = SEATING.recliners + SEATING.beanBags;

/**
 * Every seat has a number, and the number says which kind it is: 1–5 are the
 * recliners in the back row, 6 and 7 the bean bags in front. The picker lets
 * people choose the seats they actually want, any one of them on its own , 
 * so these two helpers are what everything else reads.
 */
export const SEAT_IDS: readonly number[] = Array.from({ length: MAX_GUESTS }, (_, i) => i + 1);

export type SeatKind = 'recliner' | 'beanbag';

export const seatKind = (n: number): SeatKind => (n <= SEATING.recliners ? 'recliner' : 'beanbag');

/** A seat number this room really has. Saved progress is checked against it. */
export const isSeatId = (n: unknown): n is number =>
  typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= MAX_GUESTS;

/** Recliners fill first; bean bags only once all five recliners are taken. */
export function seatsFor(guests: number): { recliners: number; beanBags: number } {
  const g = Math.min(MAX_GUESTS, Math.max(0, Math.floor(guests)));
  const recliners = Math.min(g, SEATING.recliners);
  return { recliners, beanBags: g - recliners };
}

/**
 * The seats to start someone off with when all we have is a head count, from
 * the home page, say, or older saved progress. Recliners first, as before.
 */
export function defaultSeats(guests: number): number[] {
  const { recliners, beanBags } = seatsFor(guests);
  return [
    ...Array.from({ length: recliners }, (_, i) => i + 1),
    ...Array.from({ length: beanBags }, (_, i) => SEATING.recliners + i + 1),
  ];
}

/** Tidy a list of seats: real seats only, no duplicates, in room order. */
export const cleanSeats = (seats: unknown): number[] =>
  Array.isArray(seats) ? [...new Set(seats.filter(isSeatId))].sort((a, b) => a - b) : [];

/** "2 recliners", "1 recliner + 1 bean bag", from the seats actually chosen. */
export function seatsLabel(seats: number[]): string {
  const recliners = seats.filter((n) => seatKind(n) === 'recliner').length;
  const beanBags = seats.length - recliners;
  const parts = [
    ...(recliners ? [`${recliners} ${recliners === 1 ? 'recliner' : 'recliners'}`] : []),
    ...(beanBags ? [`${beanBags} ${beanBags === 1 ? 'bean bag' : 'bean bags'}`] : []),
  ];
  return parts.join(' + ') || 'no seats yet';
}

/** "2 recliners", "5 recliners + 1 bean bag", from a head count alone. */
export const seatingLabel = (guests: number): string => seatsLabel(defaultSeats(guests));

/** The lowest price anything starts from, used for "From ₹…" on the marketing pages. */
export const ROOM_BASE = 1500;

/** A standard session. Karaoke is shorter; see its setup below. */
export const SESSION_MINUTES = 90;
export const RUNTIME = '90 min';
export const SESSION_LABEL = '90-minute private session';

/**
 * Movie Space is a three-hour session (Tanishk, 18 Nov 2026), long enough for
 * a full film with no rush at the end. It starts at any normal slot time and
 * holds the room through the slot after it as well, so the slot after it
 * cannot be booked by anyone else. It has to finish by closing, so it is not
 * offered at the last start time of the day.
 */
export const MOVIE_MINUTES = 3 * 60;

/** "90 min", "30 min", "3 hours". */
export const durationLabel = (mins: number): string =>
  mins % 60 === 0 && mins >= 120 ? `${mins / 60} hours` : `${mins} min`;

/* ------------------------------------------------------------------ */
/*  Occasions, step 1. What they are celebrating, not what they book. */
/* ------------------------------------------------------------------ */

export interface Experience {
  id: string;
  name: string;
  note: string;
  art: ArtKey;
  blurb: string;
  bestFor: string;
  setUp: string;
  cta: string;
  /** The setup we point them to on step 4. They can still pick another. */
  suggests: SetupId;
}

export const experiences: Experience[] = [
  {
    id: 'date', name: 'Date Night', note: 'Just the two of you', art: 'heart', suggests: 'date',
    blurb: "Just the two of you, a screen that's all yours, and nobody waiting on your table. No queue for the good seats, no stranger's phone lighting up two rows ahead, and no one asking you to settle the bill while the film is still running.",
    bestFor: '2 guests', setUp: 'Decor, fog entry, candlelight', cta: 'Plan a date night',
  },
  {
    id: 'watch', name: 'Watch Party', note: 'Your match, your show', art: 'screen', suggests: 'watch',
    blurb: "Your match, your show, your people, at a volume you'd never get away with at home. Bring the group, put the game on the big screen, and shout at it as loudly as it deserves.",
    bestFor: `Up to ${MAX_GUESTS} guests`, setUp: 'Big screen, full sound', cta: 'Plan a watch party',
  },
  {
    id: 'karaoke', name: 'Karaoke', note: 'Your playlist, no queue', art: 'mic', suggests: 'karaoke',
    blurb: "Your playlist, your voices, no queue and absolutely no judging. The room is closed, so the only people who hear the high note you didn't reach are the ones who came with you.",
    bestFor: `3–${MAX_GUESTS} guests`, setUp: 'Mic, lyrics on screen', cta: 'Book karaoke',
  },
  {
    id: 'proposal', name: 'Proposal', note: 'Set the scene, then ask', art: 'ring', suggests: 'date',
    blurb: "Set the scene exactly how you pictured it, then ask the question. Tell us the moment you want: the song, the slide, the cue to dim the lights, and we'll have it ready and stay out of the way.",
    bestFor: '2 guests', setUp: 'Decor, your cue, our timing', cta: 'Plan a proposal',
  },
  {
    id: 'candle', name: 'Candlelight Dinner', note: 'A table laid for two', art: 'flame', suggests: 'date',
    blurb: 'A table laid for two, warm light, and an empty room around you. Good for an anniversary, a birthday, or a Tuesday that needed rescuing.',
    bestFor: '2 guests', setUp: 'Candles, table, quiet', cta: 'Plan your dinner',
  },
  {
    id: 'standup', name: 'Stand-Up Night', note: 'Laugh as loud as you like', art: 'stage', suggests: 'movie',
    blurb: 'Pull up the specials, bring the snacks, and laugh as loud as you like. Or put someone from your own group on the floor and find out how they do.',
    bestFor: `Up to ${MAX_GUESTS} guests`, setUp: 'Lights down, volume up', cta: 'Plan a stand-up night',
  },
];

/**
 * The seventh choice: anything the six above do not cover.
 * Picking it asks the person to describe the night in their own words, which
 * we carry through the booking and read back on the call.
 */
export const OTHER = {
  id: 'other',
  name: 'Something else',
  note: 'Tell us what you have in mind',
  prompt: "What are you planning?",
  placeholder: 'A farewell, a reveal, a screening of something odd, a surprise for someone. Whatever it is, say it in your own words.',
} as const;

/* ------------------------------------------------------------------ */
/*  Time slots, step 3                                                */
/* ------------------------------------------------------------------ */

export interface Slot { id: string; start: string; end: string }

/**
 * The quarter of an hour we keep clear between one booking and the next, so
 * the room can be reset and nobody arrives while the last group is still
 * leaving (Tanishk, 11 Nov 2026). Change this one number and every start
 * time, and the number of slots in a day, follow.
 */
export const BUFFER_MINUTES = 15;

/** When the room opens and closes. The slots are worked out between them. */
const OPENS_AT = '12:00 PM';
const CLOSES_AT = '12:00 AM';
/** Closing, in minutes past midnight (midnight itself counts as 24:00). */
export const CLOSE_MINUTES = 24 * 60;

export const clockToMinutes = (clock: string): number => {
  const m = /^(\d{1,2}):(\d{2}) (AM|PM)$/.exec(clock);
  if (!m) return 0;
  return ((Number(m[1]) % 12) + (m[3] === 'PM' ? 12 : 0)) * 60 + Number(m[2]);
};

const minutesToClock = (total: number): string => {
  const t = ((total % (24 * 60)) + 24 * 60) % (24 * 60);
  const h24 = Math.floor(t / 60), mm = t % 60;
  return `${h24 % 12 || 12}:${String(mm).padStart(2, '0')} ${h24 < 12 ? 'AM' : 'PM'}`;
};

/**
 * The slots, worked out rather than typed in: each is SESSION_MINUTES long,
 * and the next one starts BUFFER_MINUTES after the one before it ends. With a
 * 90-minute session and a 15-minute gap that is seven slots between noon and
 * midnight, the last finishing exactly at closing, one fewer than when they
 * ran back to back, which is the cost of the gap.
 *
 * Start times are deliberately not on the hour. The booking flow says why, so
 * nobody reads 1:45 PM as a mistake.
 *
 * TODO(owner): confirm every slot is open for every setup.
 * Karaoke runs 30 minutes from the start of whichever slot is chosen , 
 * also to confirm. The room is still held for the whole slot, so the gap
 * after it is unchanged.
 */
export const slots: Slot[] = (() => {
  const close = clockToMinutes(CLOSES_AT) || 24 * 60;
  const out: Slot[] = [];
  for (let start = clockToMinutes(OPENS_AT); start + SESSION_MINUTES <= close;
       start += SESSION_MINUTES + BUFFER_MINUTES) {
    out.push({
      id: `s${out.length + 1}`,
      start: minutesToClock(start),
      end: minutesToClock(start + SESSION_MINUTES),
    });
  }
  return out;
})();

/**
 * When decoration can be booked (12 Nov 2026). There is one decorator, so
 * decoration is only set up for sessions STARTING from 2:30 PM up to and
 * including the 10:30 PM slot (Tanishk, 18 Nov 2026: the 10:30 PM slot can be
 * decorated too). Not the first two slots of the day. At those times Date
 * Night can still be booked, without a decoration, and the flow says so.
 *
 * api/_prices.js keeps the same list of slots for the server; the payment
 * tests fail if the two ever disagree.
 */
export const DECOR_FROM = '2:30 PM';
/** The LAST start time that can be decorated, inclusive. */
export const DECOR_UNTIL = '10:30 PM';

export function decorAvailable(slotId: string): boolean {
  const s = slots.find((x) => x.id === slotId);
  if (!s) return false;
  const start = clockToMinutes(s.start);
  return start >= clockToMinutes(DECOR_FROM) && start <= clockToMinutes(DECOR_UNTIL);
}

/**
 * How long before a session we need to know about a decoration (Tanishk,
 * 14 Nov 2026). One decorator has to buy the flowers, get to the room and
 * build the set, so three hours is the least notice that is honest to take
 * money for online.
 */
export const DECOR_NOTICE_MINUTES = 3 * 60;

/**
 * What a session can be offered, for decoration only:
 *
 *   'online'  in the decorator's hours, and far enough away, book it here
 *   'call'    in the decorator's hours, but sooner than the notice we need.
 *             We do not sell it online, because we cannot promise it; the
 *             flow offers the phone instead, and Tanishk decides on the call
 *   'closed'  outside the decorator's hours. Not offered at all, at any notice
 *
 * Nothing here touches the room itself: Movie Space, Karaoke, Watch Party and
 * an undecorated Date Night are bookable in every open slot as before.
 *
 * `now` comes from venueNow() in the browser and from the same clock on the
 * server, so both answer in Jabalpur time whatever the customer's device says.
 * Pure on purpose, the time is passed in, never read, so the truth table can
 * be tested at any hour of any day.
 */
export type DecorStatus = 'online' | 'call' | 'closed';

export function decorStatus(
  slotId: string,
  dateIso: string,
  now: { iso: string; minutes: number },
): DecorStatus {
  if (!decorAvailable(slotId)) return 'closed';
  const slot = slots.find((x) => x.id === slotId)!;
  return minutesUntil(dateIso, slot.start, now) >= DECOR_NOTICE_MINUTES ? 'online' : 'call';
}

/**
 * Minutes from `now` until a session starts. Whole days are counted from the
 * dates themselves, so a booking for tomorrow is not mistaken for one today
 * and the answer survives midnight. A date we cannot read is treated as far
 * away rather than near, so a broken value can never unlock a slot it should
 * not, the server checks the same thing again regardless.
 */
export function minutesUntil(
  dateIso: string,
  start: string,
  now: { iso: string; minutes: number },
): number {
  const day = (iso: string) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
    return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : NaN;
  };
  const from = day(now.iso), to = day(dateIso);
  if (Number.isNaN(from) || Number.isNaN(to)) return Number.POSITIVE_INFINITY;
  return (to - from) / 60000 + clockToMinutes(start) - now.minutes;
}

/** "7:30 PM" plus 30 minutes is "8:00 PM". Only used for the shorter karaoke session. */
export function addMinutes(clock: string, mins: number): string {
  if (!/^\d{1,2}:\d{2} (AM|PM)$/.test(clock)) return clock;
  return minutesToClock(clockToMinutes(clock) + mins);
}

/* ------------------------------------------------------------------ */
/*  Which slots are already taken                                      */
/* ------------------------------------------------------------------ */

/**
 * How long a booking holds the room. Movie Space is three hours; everything
 * else holds the whole 90-minute slot (karaoke included: the room is still
 * held for the full slot even though the singing is 30 minutes).
 */
export const holdMinutes = (setupId: string): number =>
  setupId === 'movie' ? MOVIE_MINUTES : SESSION_MINUTES;

/** A stretch of the day already booked, [start, end) in minutes, buffer included. */
export type Busy = [number, number];

/**
 * True when a session of this setup starting at this slot would run into a
 * booking already made. `busy` comes from /api/slots for the chosen date.
 */
export function clashes(busy: Busy[], slotId: string, setupId: string): boolean {
  const s = slots.find((x) => x.id === slotId);
  if (!s) return false;
  const a = clockToMinutes(s.start);
  const b = a + holdMinutes(setupId);
  return busy.some(([x, y]) => a < y && b > x);
}

/** A slot is free for at least a normal 90-minute session. */
export const slotFree = (busy: Busy[], slotId: string): boolean => !clashes(busy, slotId, 'date');

/** The setup finishes by closing time if it starts at this slot. */
export function fitsBeforeClose(slotId: string, setupId: string): boolean {
  const s = slots.find((x) => x.id === slotId);
  if (!s) return true;
  return clockToMinutes(s.start) + holdMinutes(setupId) <= CLOSE_MINUTES;
}

/* ------------------------------------------------------------------ */
/*  Setups, step 4. What they actually book.                          */
/* ------------------------------------------------------------------ */

export type SetupId = 'date' | 'movie' | 'karaoke' | 'watch';

export interface Setup {
  id: SetupId;
  name: string;
  tagline: string;
  art: ArtKey;
  /** Session length, or null where it has not been set. */
  minutes: number | null;
  /** Fewer than this and it cannot be booked online, they call instead. */
  minGuests: number;
  maxGuests: number;
  /** Shown on the card as "₹150 per person", beside the total. */
  perPerson?: number;
  /** A decoration package is part of this setup and must be picked. */
  hasDecor: boolean;
  /** Step 5 offers add-ons for this setup; otherwise step 5 is skipped. */
  hasAddons: boolean;
  includes: string[];
  /** Key into the booking media (see BookingMedia.astro). Without one, the card is illustrated. */
  photo?: string;
  /** Set when the whole setup is not open for online booking yet. */
  closed?: string;
  /** Who it is built for, said gently rather than enforced. */
  idealFor?: number;
}

/** Shown when someone cannot book a setup online. Wording from the owner. */
export const CALL_US = 'This service is not available for online booking. Please contact us directly at the provided phone number.';

/** Movie Space, 3 hours: one price for any group up to 7 (Tanishk, 23 Nov 2026). */
const MOVIE_PRICE = 2500;

/**
 * Karaoke at ₹150 a head is confirmed for 3–5 people.
 * TODO(owner): 6–7 was described as "₹500", which contradicts ₹150 a head.
 * Until that is settled, 6–7 can still be booked but is priced on the call.
 */
const KARAOKE_RATE = 150;
const KARAOKE_PRICED_MAX = 5;

export const setups: Setup[] = [
  {
    id: 'date', name: 'Celebration & Date Night', tagline: 'Decorated, candlelit, made for two',
    art: 'heart', minutes: SESSION_MINUTES, minGuests: 1, maxGuests: MAX_GUESTS, idealFor: 2,
    hasDecor: true, hasAddons: true, photo: 'setup-date',
    includes: ['Private room, 90 min', 'Your choice of decoration', 'Fog entry', 'Candlelight setup'],
  },
  {
    id: 'movie', name: 'Movie Space', tagline: 'A full film, three hours, no rush',
    art: 'screen', minutes: MOVIE_MINUTES, minGuests: 1, maxGuests: MAX_GUESTS,
    hasDecor: false, hasAddons: false,
    includes: ['Private room, 3 hours', 'Big screen + sound', `Up to ${MAX_GUESTS} guests`],
  },
  {
    id: 'karaoke', name: 'Karaoke', tagline: 'Thirty minutes, full volume',
    art: 'mic', minutes: 30, minGuests: 3, maxGuests: MAX_GUESTS, perPerson: KARAOKE_RATE,
    hasDecor: false, hasAddons: false,
    includes: ['Private room, 30 min', 'Mic + lyrics on screen', 'Minimum 3 guests'],
  },
  {
    // TODO(owner): Watch Party's duration, price, guest limit and flow were not
    // given. It is listed so people can see it exists, and closed to online booking.
    id: 'watch', name: 'Watch Party', tagline: 'Your match, on the big screen',
    art: 'stage', minutes: null, minGuests: 1, maxGuests: MAX_GUESTS,
    hasDecor: false, hasAddons: false,
    includes: ['Big screen + full sound', 'Bring the whole group'],
    closed: 'Booked by phone for now. Call us and we will set it up.',
  },
];

export const setupOf = (id: string) => setups.find((s) => s.id === id) ?? null;

/** What a setup costs for this many guests, or why it cannot be booked online. */
export function setupPrice(id: string, guests: number): {
  amount: number | null;
  /** Shown under the price, e.g. "₹150 per person". */
  note?: string;
  /** Set when it cannot be booked online at this group size. */
  blocked?: string;
} {
  const s = setupOf(id);
  if (!s) return { amount: null, blocked: 'Pick a setup.' };
  if (s.closed) return { amount: null, blocked: s.closed };
  if (guests > s.maxGuests) return { amount: null, blocked: `Up to ${s.maxGuests} guests can book online. ${CALL_US}` };
  if (guests < s.minGuests) return { amount: null, blocked: CALL_US };

  switch (s.id) {
    case 'date':
      return { amount: ROOM_BASE, note: 'plus your decoration' };
    case 'movie':
      return { amount: MOVIE_PRICE, note: `up to ${s.maxGuests} guests` };
    case 'karaoke':
      return guests <= KARAOKE_PRICED_MAX
        ? { amount: KARAOKE_RATE * guests, note: `₹${KARAOKE_RATE} per person` }
        : { amount: null, note: `Price for ${KARAOKE_PRICED_MAX + 1}–${s.maxGuests} confirmed on call` };
    default:
      return { amount: null };
  }
}

/* ------------------------------------------------------------------ */
/*  Add-ons, step 5. Date Night only.                                 */
/* ------------------------------------------------------------------ */

export interface AddonOption {
  id: string;
  name: string;
  /** null = not set yet; it shows as "confirmed on call" and blocks online payment. */
  price: number | null;
  /** Said where the price would be when there is no price, e.g. "₹700–₹800". */
  priceNote?: string;
  /** Key into the booking media. Without one, the card is illustrated. */
  photo?: string;
}

export interface AddonGroup {
  id: string;
  name: string;
  blurb: string;
  art: ArtKey;
  options: AddonOption[];
  /** A line under the group pointing people to the phone for what is not online. */
  callFor?: string;
}

/**
 * One choice per group (tap again to remove it).
 *
 * Deliberately NOT here, per the owner: bubble entry, rose (separately),
 * LED balloons, snack platter. Fog entry and candlelight are already in every
 * decoration package, so they are not sold again.
 *
 * To add a photograph: save it in src/assets/booking/ as addon-<id>.jpg and
 * rebuild (see that folder's README). Prices are repeated in api/_prices.js,
 * which is what Razorpay charges; tests/payments.spec.ts fails if they differ.
 */
export const addonGroups: AddonGroup[] = [
  {
    id: 'bouquet', name: 'Flower bouquet', art: 'heart',
    blurb: 'Waiting on the table when you walk in.',
    /* Tanishk, 20 Nov 2026: these three, with his photographs and prices. The
       ids stay s/m/l so bookings already saved in someone's browser still match. */
    options: [
      { id: 'bouquet-s', name: 'Small red rose bouquet', price: 300 },
      { id: 'bouquet-m', name: 'Pink rose bouquet',      price: 450 },
      { id: 'bouquet-l', name: 'Big red rose bouquet',   price: 650 },
    ],
  },
  {
    id: 'cake', name: 'Cake', art: 'flame',
    blurb: 'Half a kilo, ready on the table with a knife and candles.',
    /* Tanishk, 20 Nov 2026: every cake is ½ kg. He has not named the heart-shaped
       one or the white one yet ("name inke baad mai add kr lenge"), so they are
       called by how they look until he does. TODO(owner): their real names. */
    options: [
      { id: 'cake-heart',        name: 'Heart-shaped cake',  price: 380 },
      { id: 'cake-butterscotch', name: 'Butterscotch',       price: 380 },
      { id: 'cake-chocolate',    name: 'Chocolate waffle',   price: 380 },
      { id: 'cake-white',        name: 'White cake',         price: 400 },
      { id: 'cake-pineapple',    name: 'Pineapple',          price: 310 },
    ],
  },
  {
    /* Tanishk, 11 Nov 2026: this was listed as a photoshoot by mistake. It is a
       video, we film the celebration and hand back a 15-minute edited film.
       The ids stay as they are: they key the photographs in BookingMedia and
       any booking already saved in someone's browser. */
    id: 'photo', name: 'Celebration video', art: 'ring',
    blurb: 'We film your celebration and edit it into a 15-minute video.',
    options: [
      { id: 'photo-15', name: '15-minute edited video', price: null, priceNote: '₹700–₹800' },
    ],
    callFor: 'Want something more elaborate? Longer films are arranged by phone, not online.',
  },
];

export const addonOf = (id: string) => {
  for (const g of addonGroups) {
    const o = g.options.find((x) => x.id === id);
    if (o) return { group: g, option: o };
  }
  return null;
};

/* ------------------------------------------------------------------ */
/*  The one place a total is worked out                                */
/* ------------------------------------------------------------------ */

export interface Line { label: string; amount: number | null; note?: string }

export interface Quote {
  lines: Line[];
  /** The sum of every line that has a price. */
  total: number;
  /** Labels of lines without a price yet. When non-empty, `total` is a floor. */
  unpriced: string[];
  /** Why this cannot be booked online, if it cannot. */
  blocked?: string;
}

/**
 * Price a booking.
 * `decorPrice` is passed in rather than looked up so this file does not import
 * the photographs (which would pull image metadata into every page's script).
 */
export function quote(sel: {
  setup: string;
  guests: number;
  decor?: { name: string; price: number | null } | null;
  addons?: string[];
}): Quote {
  const lines: Line[] = [];
  const s = setupOf(sel.setup);
  const sp = setupPrice(sel.setup, sel.guests);
  if (s) lines.push({ label: s.name, amount: sp.amount, note: sp.note });
  if (s?.hasDecor && sel.decor) {
    lines.push({ label: `${sel.decor.name} decoration`, amount: sel.decor.price });
  }
  if (s?.hasAddons) {
    (sel.addons ?? []).forEach((id) => {
      const hit = addonOf(id);
      if (hit) lines.push({ label: `${hit.group.name}: ${hit.option.name}`, amount: hit.option.price, note: hit.option.priceNote });
    });
  }
  return {
    lines,
    total: lines.reduce((sum, l) => sum + (l.amount ?? 0), 0),
    unpriced: lines.filter((l) => l.amount === null).map((l) => l.label),
    blocked: sp.blocked,
  };
}

/* ------------------------------------------------------------------ */
/*  For the marketing pages                                            */
/* ------------------------------------------------------------------ */

/** The public add-on list on the tickets page, from the same data the flow charges. */
export const priceList = addonGroups.flatMap((g) => g.options.map((o) => ({
  name: g.options.length > 1 ? `${g.name}, ${o.name.toLowerCase()}` : o.name,
  price: o.price,
  priceNote: o.priceNote,
}))).sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity) || a.name.localeCompare(b.name));

/* ------------------------------------------------------------------ */
/*  House rules, agreed to on the last step, before paying.           */
/* ------------------------------------------------------------------ */

/**
 * What a customer agrees to before they pay (Tanishk, 14 Nov 2026).
 *
 * TODO(owner): this is plain wording, not checked by anyone legal. Tanishk is
 * to confirm the final text. Editing it is the whole job, add, remove or
 * reword an entry and the booking flow, the tick boxes and the line in the
 * email all follow. Bump HOUSE_RULES_VERSION whenever the wording changes, so
 * an old booking still says which version was agreed to.
 *
 * Every rule here must be ticked before the pay button turns on. If a rule is
 * ever advisory rather than binding, give it `optional: true` instead of
 * leaving it out, so it still shows.
 */
export const HOUSE_RULES_VERSION = '2026-12-08';

export interface HouseRule {
  id: string;
  /**
   * Written to be read straight after "I agree", so it starts with "to…" or
   * "that…", never as a sentence of its own. Reword and the tick box follows.
   */
  text: string;
  optional?: boolean;
}

export const HOUSE_RULES: HouseRule[] = [
  { id: 'smoking',     text: 'not to smoke or drink alcohol inside the room.' },
  { id: 'celebration', text: 'that the room is only for celebrations, and no obscenity is allowed inside.' },
  { id: 'staff',       text: "to follow the team's instructions while we are there." },
  { id: 'damage',      text: 'to look after the room, and to cover anything we damage.' },
  { id: 'more',        text: 'that any other house rule will be told to us before the booking is confirmed.' },
];

/** Small print under the tick boxes (Tanishk, 8 Dec 2026). Told, not ticked. */
export const BOOKING_NOTES: string[] = [
  'Advance payment is non-refundable.',
  'The room is under CCTV surveillance for security only. We respect your privacy and never share your clips.',
];

/** The ids that have to be ticked before a booking can be paid for. */
export const requiredRules = (): string[] =>
  HOUSE_RULES.filter((r) => !r.optional).map((r) => r.id);

/**
 * True when every required rule has been ticked. Anything that is not a list
 * counts as nothing ticked: saved progress comes out of the visitor's own
 * browser, and a value hand-edited to an object once crashed every render.
 */
export const rulesAccepted = (agreed: unknown): boolean =>
  Array.isArray(agreed) && requiredRules().every((id) => agreed.includes(id));

export const stepNames = ['Occasion', 'Date & guests', 'Time', 'Setup', 'Add-ons', 'Pay'];
