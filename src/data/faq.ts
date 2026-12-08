export interface FaqItem { q: string; a: string }
export interface FaqSection { n: string; label: string; items: FaqItem[] }

export const faqSections: FaqSection[] = [
  {
    n: '01', label: 'Money',
    items: [
      { q: 'What does it cost?',
        a: 'Movie Space is ₹2,500 for 3 hours, for up to 7 guests. Celebration & Date Night is ₹1,500 plus the decoration you choose. Karaoke is ₹150 per person for 30 minutes, with a minimum of 3. Cake, flowers and a video of your celebration are optional extras, and taxes and applicable charges are additional.' },
      { q: 'When and how do I pay?',
        a: "Online, by UPI, card or netbanking. When you finish a booking you can pay straight away in Razorpay's secure checkout, which confirms your booking, or send a booking request and pay after we call. Advance payment is non-refundable if you cancel, but if we can't give you the slot, you get a full refund. Your card and bank details go to Razorpay, never to us." },
      { q: 'I paid. Is my booking confirmed?',
        a: "Yes. Your booking is confirmed the moment your payment goes through: the booking screen says so, and a receipt arrives by email. We still call you to go over the details." },
      { q: 'Will the price change after I book?',
        a: "Not unless you change the booking. If you add guests, decor or food later, we'll tell you what it costs before we add it." },
    ],
  },
  {
    n: '02', label: 'The room',
    items: [
      { q: 'Is the room really private?',
        a: 'Yes. For the length of your session the room is reserved for your group only, with no shared seating and no other bookings running alongside yours. There is CCTV, for security only, and we never share your clips.' },
      { q: 'How many people can come?',
        a: "Up to 7 can book online. Karaoke needs at least 3. For fewer, call us and we'll see what we can do. Date Night is set up for two." },
      { q: 'How long is a session?',
        a: '90 minutes from the time your slot starts. Movie Space is 3 hours, so there is time for a full film, and karaoke is 30 minutes. We leave 15 minutes between bookings to reset the room, so you are never waiting on the group before you. If you need longer, ask us. If the slot after yours is free, we can usually work something out.' },
      { q: 'Can we choose what to watch?',
        a: "Yes. Bring whatever you want to play, and we'll help you get it on the screen. Please make sure you have the right to play it." },
    ],
  },
  {
    n: '03', label: 'Bringing things',
    items: [
      { q: 'Can we bring our own cake, food or decor?',
        a: "Tell us what you're planning when you pre-book and we'll confirm what's allowed. We also offer cake, food and decor as add-ons if you'd rather we set it up." },
      { q: 'Can we decorate the room ourselves?',
        a: "Usually yes, within reason and within your session time. Check with us first so we can tell you what won't work with the room or the equipment." },
      { q: 'Can we take photos and video?',
        a: 'Of your own group, as much as you like. We also offer a 15-minute photo shoot as an add-on.' },
    ],
  },
  {
    n: '04', label: 'Plans changing',
    items: [
      { q: 'Can I reschedule or cancel?',
        a: "Yes. Tell us as early as you can and we'll move your slot if one is free. Advance payment is non-refundable if you cancel. The full terms are on our <a href=\"/refunds/\">cancellations page</a>." },
      { q: "What if I'm running late?",
        a: "Call us. Your slot has a fixed end time because of the booking after yours, but we'll do what we can." },
    ],
  },
  {
    n: '05', label: 'Finding us',
    items: [
      { q: 'Where are you, and when are you open?',
        a: "We're at 325, Jai Nagar Rd, near Indore Sweet, above Olympus Cafe, 2nd Floor, Labour Chowk, Jabalpur. Sessions run 12 PM to 12 AM, all 7 days, and we confirm your slot when we call you." },
      { q: 'Can I see the room before I book?',
        a: "Once we're open, yes. Just ask on the call. Before that there isn't much to see, so we'd rather not waste your trip." },
    ],
  },
];

/** The six most useful questions, for the home page. */
export const homeFaq: FaqItem[] = [
  faqSections[0].items[0], faqSections[1].items[0], faqSections[1].items[1],
  faqSections[2].items[0], faqSections[4].items[0], faqSections[0].items[1],
];
