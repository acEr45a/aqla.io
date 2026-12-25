// Keep targets in dashboard reading order and outside optional disclosures.
export const TOUR_STEPS = [
  {
    selector: '[data-tour="mind"]',
    title: "Your mind",
    body: "Start a focus session or record a break here.",
  },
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
  {
    selector: '[data-tour="tasks"]',
    title: "Tasks and Results",
    body: "Try a task or open Results to review past attempts and check-ins.",
  },
];
