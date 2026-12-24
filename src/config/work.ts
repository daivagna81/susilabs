export type WorkCategory =
  | "Custom Pieces"
  | "Awards & Mementos"
  | "Prototypes"
  | "Functional Parts";

export interface WorkItem {
  id: string;
  title: string;
  category: WorkCategory;
  kind: "studio_sample" | "client_work";
  materialId: string;
  materialLabel: string;
  finish: string;
  dimensionsMm: string;
  story: string;
  /** Links into /print?sample=<studioSampleId> when an interactive sample STL is available */
  studioSampleId?: "folded-lampshade" | "calibration-cube" | "bracket-overhang";
  /** Visual layout weight in the asymmetric editorial grid */
  layoutSpan: "wide" | "tall" | "standard";
  /** Clean architectural SVG study artwork identifier */
  artworkVariant: "lampshade" | "monolith-award" | "enclosure" | "bracket";
}

/**
 * All current entries are clearly labelled `studio_sample` until Susi Labs supplies
 * verified client photographs and project copy. No invented clients or claims.
 */
export const WORK_ITEMS: WorkItem[] = [
  {
    id: "folded-lampshade-01",
    title: "Pleated Shade Study 01",
    category: "Custom Pieces",
    kind: "studio_sample",
    materialId: "pla-matte",
    materialLabel: "Matte PLA — Warm Chalk",
    finish: "Unfinished matte shell, 0.20 mm layers",
    dimensionsMm: "128 × 128 × 144 mm",
    story:
      "An original faceted luminaire shell exploring how directional studio light catches fine stepped pleats without post-sanding.",
    studioSampleId: "folded-lampshade",
    layoutSpan: "wide",
    artworkVariant: "lampshade",
  },
  {
    id: "monolith-memento-02",
    title: "Stepped Brass-Insert Memento",
    category: "Awards & Mementos",
    kind: "studio_sample",
    materialId: "pla-matte",
    materialLabel: "Matte PLA — Obsidian Black",
    finish: "Low-sheen matte with chamfered recess for engraved plate",
    dimensionsMm: "72 × 48 × 165 mm",
    story:
      "A weighted desk award study designed for small-batch events where crisp geometric typography and consistent matte surfaces matter.",
    layoutSpan: "tall",
    artworkVariant: "monolith-award",
  },
  {
    id: "sensor-enclosure-03",
    title: "Split Instrument Housing",
    category: "Prototypes",
    kind: "studio_sample",
    materialId: "petg-functional",
    materialLabel: "Functional PETG — Carbon Grey",
    finish: "Satin external shell, 0.12 mm fine profile",
    dimensionsMm: "94 × 62 × 34 mm",
    story:
      "A two-piece benchtop housing study verifying board standoffs, recessed fasteners, and ventilation slots before tooling commitments.",
    layoutSpan: "standard",
    artworkVariant: "enclosure",
  },
  {
    id: "cantilever-mount-04",
    title: "Asymmetrical Cable & Sensor Bracket",
    category: "Functional Parts",
    kind: "studio_sample",
    materialId: "petg-functional",
    materialLabel: "Functional PETG — Signal Orange",
    finish: "Satin functional walls with clean support removal",
    dimensionsMm: "68 × 42 × 46 mm",
    story:
      "A stepped cantilever mounting bracket used to test overhang support removal, bolt clearance, and layer-orientation strength.",
    studioSampleId: "bracket-overhang",
    layoutSpan: "standard",
    artworkVariant: "bracket",
  },
];
