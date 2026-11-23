import type { Athlete } from "./athletes";

const previewProfile = (
  id: string,
  slug: string,
  name: string,
  image: string,
  imagePosition = "center",
): Athlete => ({
  id,
  slug,
  name,
  location: "LAYOUT PREVIEW",
  sport: "running",
  events: ["SAMPLE PROFILE"],
  headline: "Sample profile for local layout preview",
  image,
  gallery: [],
  profileVideo: null,
  askAbout: "Sample topics are shown here in local layout previews.",
  imagePosition,
  intro: "Local sample profile for layout preview only.",
  bio: "This sample profile is included in local development to preview the athlete directory layout.",
  achievements: [],
  bests: [],
  specialties: [],
  consultations: [],
});

/** Local-only sample profiles; never mix these into a production directory. */
export const previewAthletes: Athlete[] = [
  previewProfile(
    "preview-jakob-ingebrigtsen",
    "jakob-ingebrigtsen",
    "Jakob Ingebrigtsen",
    "/images/preview/demo-jakob.png",
  ),
  previewProfile(
    "preview-josh-kerr",
    "josh-kerr",
    "Josh Kerr",
    "/images/preview/demo-josh.png",
  ),
  previewProfile(
    "preview-mohamed-el-guerrouj",
    "mohamed-el-guerrouj",
    "Mohamed El Guerrouj",
    "/images/preview/demo-mohamed.png",
  ),
  previewProfile(
    "preview-michael-clarke",
    "michael-clarke",
    "Michael Clarke",
    "/images/preview/demo-michael.png",
  ),
  previewProfile(
    "preview-ethan-newell",
    "ethan-newell",
    "Ethan Newell",
    "/images/preview/demo-runner.png",
  ),
];
