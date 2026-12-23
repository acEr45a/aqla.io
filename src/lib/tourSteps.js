// Keep targets in dashboard reading order and outside optional disclosures.
export const TOUR_STEPS = [
  {
    selector: '[data-tour="signals"]',
    title: "Your latest ratings",
    body: "See your most recent check-in and how many days you checked in this week.",
  },
  {
    selector: '[data-tour="checkin"]',
    title: "Daily check-in",
    body: "Rate your clarity, energy, sleep quality and stress once a day.",
  },
];
