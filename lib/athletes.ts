export type Consultation = {
  id: string;
  title: string;
  minutes: number;
  pricePence: number;
  description: string;
  topics: string[];
};
export type Athlete = {
  id: string;
  slug: string;
  legacySlug?: string;
  name: string;
  location: string;
  sport: "running";
  events: string[];
  headline: string;
  image: string | null;
  gallery: string[];
  profileVideo: string | null;
  askAbout: string;
  imagePosition: string;
  intro: string;
  bio: string;
  achievements: string[];
  bests: { event: string; time: string }[];
  specialties: string[];
  consultations: Consultation[];
};
export const eventGroups = [
  "All events",
  "800m & 1500m",
  "5K & 10K",
  "Cross country",
  "Half & marathon",
] as const;
export const athleteEventOptions = [
  "800m",
  "1500m",
  "3000m",
  "5K",
  "10K",
  "Cross country",
  "Half marathon",
  "Marathon",
] as const;
const sessions = (base: number): Consultation[] => [
  {
    id: "quick-questions",
    title: "Quick questions",
    minutes: 15,
    pricePence: base,
    description:
      "One question. A fresh perspective. Talk through a specific training or racing challenge.",
    topics: ["Your biggest question", "Practical next steps"],
  },
  {
    id: "training-consultation",
    title: "Training consultation",
    minutes: 30,
    pricePence: base * 2,
    description:
      "Bring your training, your goals and your sticking points. Let’s find a clearer way forward.",
    topics: [
      "Your current routine",
      "Training and recovery balance",
      "Ideas for your next block",
    ],
  },
  {
    id: "race-deep-dive",
    title: "Race-day deep dive",
    minutes: 60,
    pricePence: base * 3,
    description:
      "Make a plan for the start line. A focused conversation about preparation, pacing and racing with confidence.",
    topics: [
      "Race preparation",
      "Pacing and mindset",
      "Your questions, in detail",
    ],
  },
];
export const athletes: Athlete[] = [
  {
    id: "demo-001",
    slug: "ellie-morgan",
    name: "Ellie Morgan",
    location: "Leeds, UK",
    sport: "running",
    events: ["5K & 10K", "Cross country"],
    headline: "Big-race experience. Down-to-earth advice.",
    image: "/images/runner-female.jpg",
    gallery: [],
    profileVideo: null,
    askAbout: "Training consistency, race confidence and 5K/10K racing.",
    imagePosition: "68% center",
    intro: "Find your rhythm. Trust your race.",
    bio: "A Yorkshire-based distance runner with a love for muddy cross-country courses and fast track nights. My best running has come from consistency, curiosity and learning to trust the process. I love helping runners make sense of their training and feel more confident on race day.",
    achievements: [
      "British Championships 5,000m finalist",
      "England cross-country representative",
      "Sub-16-minute 5K",
    ],
    bests: [
      { event: "5,000M", time: "15:42" },
      { event: "10,000M", time: "32:38" },
    ],
    specialties: ["5K & 10K racing", "Race confidence", "Training consistency"],
    consultations: sessions(3000),
  },
  {
    id: "demo-002",
    slug: "daniel-reed",
    name: "Daniel Reed",
    location: "London, UK",
    sport: "running",
    events: ["Half & marathon", "5K & 10K"],
    headline: "For the long run. And the bigger picture.",
    image: "/images/runner-male.jpg",
    gallery: [],
    profileVideo: null,
    askAbout: "Marathon preparation, pacing strategy and balancing running with life.",
    imagePosition: "50% center",
    intro: "Make the next 26.2 count.",
    bio: "From club training nights to the championship marathon start line, I’ve learnt that a good race begins long before the gun. I’m here to share what experience has taught me about patient progress, pacing and balancing ambitious running with everyday life.",
    achievements: [
      "British marathon championship top 20",
      "England road-running representative",
      "Sub-2:20 marathon",
    ],
    bests: [
      { event: "HALF MARATHON", time: "1:04:52" },
      { event: "MARATHON", time: "2:17:36" },
    ],
    specialties: [
      "Marathon preparation",
      "Pacing strategy",
      "Balancing running & life",
    ],
    consultations: sessions(3500),
  },
  {
    id: "demo-003",
    slug: "oliver-hayes",
    name: "Oliver Hayes",
    location: "Manchester, UK",
    sport: "running",
    events: ["800m & 1500m", "5K & 10K"],
    headline: "Track speed. A calmer head on the start line.",
    image: null,
    gallery: [],
    profileVideo: null,
    askAbout: "Middle-distance tactics, recovery and stepping up to 5K.",
    imagePosition: "43% center",
    intro: "Small details. A different race.",
    bio: "A middle-distance runner who still gets excited by the sound of the last-lap bell. Years of track racing have taught me how much the little things matter: recovering well, committing to a plan and keeping a cool head when a race changes. Let’s talk about what that could mean for your running.",
    achievements: [
      "British Championships 1,500m finalist",
      "National indoor championship medallist",
      "Sub-four-minute miler",
    ],
    bests: [
      { event: "1,500M", time: "3:39.84" },
      { event: "MILE", time: "3:57.62" },
    ],
    specialties: ["Middle distance", "Race tactics", "Stepping up to 5K"],
    consultations: sessions(2500),
  },
];
export function money(pence: number) {
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
    minimumFractionDigits: pence % 100 ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(pence / 100);
}
export function getAthlete(slug: string) {
  return athletes.find((a) => a.slug === slug);
}
