export type MaterialTechnology = "fdm" | "resin";

export interface MaterialSwatch {
  id: string;
  name: string;
  hex: string;
  finish: "matte" | "satin" | "semi-gloss";
  /** Toggle true/false in /admin -> Colours to control which colours display on /materials and /print */
  availableInStudio: boolean;
}

export interface MaterialSpec {
  id: string;
  code: string;
  technology: MaterialTechnology;
  name: string;
  shortLabel: string;
  inventoryStatus: "development_sample" | "confirmed";
  summary: string;
  everydayUses: string[];
  finishDescription: string;
  limitations: string[];
  heatResistanceNote: string;
  strengthProfile: string;
  swatches: MaterialSwatch[];
  defaultSwatchId: string;
  /** Mapped filament preset ID on the OrcaSlicer worker (never an arbitrary path) */
  workerFilamentPresetId: string;
  /** Default rate in INR per gram (editable in /admin -> Pricing & Rates) */
  ratePerGramPaise: number;
  studioEnabled: boolean;
}

/**
 * Single source of truth for default studio materials & swatches.
 * Live displayed colours are controlled from /admin -> Colours.
 */
export const MATERIALS: MaterialSpec[] = [
  {
    id: "pla-matte",
    code: "PLA",
    technology: "fdm",
    name: "PLA",
    shortLabel: "PLA",
    inventoryStatus: "development_sample",
    summary:
      "Clean, crisp detail with sharp edge definition and reliable dimensional accuracy for everyday models and prototypes.",
    everydayUses: [
      "Desk objects, lampshades, and architectural scale models",
      "Custom awards, mementos, and display pieces",
      "Early visual prototypes and fit-check housings",
    ],
    finishDescription:
      "Clean, consistent surface with crisp layer definition.",
    limitations: [
      "Softens above ~55 °C — not suited for car interiors or hot-water contact",
      "More rigid than tough; thin clips may snap under repeated flexing",
    ],
    heatResistanceNote: "Indoor ambient use (up to ~55 °C)",
    strengthProfile: "Stiff, crisp detail, low warp",
    swatches: [
      { id: "signal-orange", name: "Signal Orange", hex: "#E65214", finish: "matte", availableInStudio: true },
      { id: "obsidian-black", name: "Obsidian Black", hex: "#1C1D20", finish: "matte", availableInStudio: true },
      { id: "warm-chalk", name: "Warm Chalk", hex: "#ECE6DA", finish: "matte", availableInStudio: true },
      { id: "slate-ash", name: "Slate Ash", hex: "#5C6066", finish: "matte", availableInStudio: true },
      { id: "crimson-clay", name: "Crimson Clay", hex: "#B9332B", finish: "matte", availableInStudio: true },
      { id: "ochre-gold", name: "Ochre Yellow", hex: "#DCA628", finish: "matte", availableInStudio: true },
      { id: "forest-pine", name: "Forest Pine", hex: "#2E604A", finish: "matte", availableInStudio: true },
      { id: "cobalt-blue", name: "Cobalt Blue", hex: "#265599", finish: "matte", availableInStudio: true },
      { id: "sand-terracotta", name: "Sand Terracotta", hex: "#C27652", finish: "matte", availableInStudio: true },
      { id: "olive-stone", name: "Olive Stone", hex: "#6B6E58", finish: "matte", availableInStudio: true },
      { id: "deep-plum", name: "Deep Plum", hex: "#5D3458", finish: "matte", availableInStudio: true },
      { id: "mist-silver", name: "Mist Silver", hex: "#A8ADB5", finish: "matte", availableInStudio: true },
    ],
    defaultSwatchId: "slate-ash",
    workerFilamentPresetId: "susi_pla_generic_04",
    ratePerGramPaise: 450,
    studioEnabled: true,
  },
  {
    id: "petg-functional",
    code: "PETG",
    technology: "fdm",
    name: "PETG",
    shortLabel: "PETG",
    inventoryStatus: "development_sample",
    summary:
      "Balanced toughness, slight flex, and higher heat resistance for everyday brackets, enclosures, and utilitarian parts.",
    everydayUses: [
      "Wall mounts, cable guides, jigs, and replacement clips",
      "Electronics enclosures and workshop fixtures",
      "Outdoor-adjacent or warm-environment functional parts",
    ],
    finishDescription:
      "Subtle satin sheen with strong layer adhesion.",
    limitations: [
      "Fine overhangs can show slight stringing compared to PLA",
      "Not suited for sustained temperatures above ~75 °C",
    ],
    heatResistanceNote: "Moderate heat & moisture tolerance (up to ~75 °C)",
    strengthProfile: "Impact-resistant, slight flex, durable",
    swatches: [
      { id: "carbon-grey", name: "Carbon Grey", hex: "#2A2D32", finish: "satin", availableInStudio: true },
      { id: "safety-orange", name: "Signal Orange", hex: "#FF641E", finish: "satin", availableInStudio: true },
      { id: "natural-mist", name: "Natural Mist", hex: "#D9D6CE", finish: "satin", availableInStudio: true },
      { id: "deep-cobalt", name: "Deep Cobalt", hex: "#25416E", finish: "satin", availableInStudio: true },
      { id: "industrial-yellow", name: "Industrial Yellow", hex: "#D8A122", finish: "satin", availableInStudio: true },
      { id: "ruby-red", name: "Ruby Red", hex: "#A82824", finish: "satin", availableInStudio: true },
      { id: "emerald-teal", name: "Emerald Teal", hex: "#266B58", finish: "satin", availableInStudio: true },
      { id: "arctic-white", name: "Arctic White", hex: "#EDEBE6", finish: "satin", availableInStudio: true },
    ],
    defaultSwatchId: "carbon-grey",
    workerFilamentPresetId: "susi_petg_generic_04",
    ratePerGramPaise: 550,
    studioEnabled: true,
  },
  {
    id: "petg-hs",
    code: "PETG-HS",
    technology: "fdm",
    name: "PETG-HS",
    shortLabel: "PETG-HS",
    inventoryStatus: "development_sample",
    summary:
      "High-flow PETG formulated for faster production cycles and consistent inter-layer bonding on batch runs.",
    everydayUses: [
      "Rapid functional brackets, mounts, and utility hardware",
      "Small-batch production housings with faster turnaround",
      "Durable fixtures and mechanical enclosures",
    ],
    finishDescription:
      "Clean, even satin finish optimized for high-speed extrusion.",
    limitations: [
      "Not suited for sustained temperatures above ~75 °C",
      "Less stiff than PA-CF on thin long-span structural beams",
    ],
    heatResistanceNote: "Moderate heat & moisture tolerance (up to ~75 °C)",
    strengthProfile: "High-speed flow, tough, durable",
    swatches: [
      { id: "petghs-black", name: "Black", hex: "#1B1C20", finish: "satin", availableInStudio: true },
      { id: "petghs-grey", name: "Slate Grey", hex: "#5A5F66", finish: "satin", availableInStudio: true },
      { id: "petghs-white", name: "White", hex: "#EAE7E0", finish: "satin", availableInStudio: true },
      { id: "petghs-orange", name: "Orange", hex: "#F25D1A", finish: "satin", availableInStudio: true },
      { id: "petghs-blue", name: "Blue", hex: "#28508A", finish: "satin", availableInStudio: true },
    ],
    defaultSwatchId: "petghs-black",
    workerFilamentPresetId: "susi_petg_hs_04",
    ratePerGramPaise: 580,
    studioEnabled: true,
  },
  {
    id: "abs-engineering",
    code: "ABS",
    technology: "fdm",
    name: "ABS",
    shortLabel: "ABS",
    inventoryStatus: "development_sample",
    summary:
      "Tough, heat-resistant engineering thermoplastic printed in an enclosed chamber for durable mechanical parts.",
    everydayUses: [
      "Automotive interior mounts, dashboards, and heat-exposed housings",
      "Snap-fit enclosures, gears, and rugged workshop jigs",
      "End-use industrial parts accepting heat-set brass inserts",
    ],
    finishDescription:
      "Smooth industrial finish that sands and post-processes cleanly.",
    limitations: [
      "Large flat geometries may require brims or fillets to prevent corner warping",
      "Gradually yellows under prolonged direct outdoor UV exposure (choose ASA for outdoors)",
    ],
    heatResistanceNote: "High heat tolerance (up to ~95 °C)",
    strengthProfile: "High impact strength, machinable, tough",
    swatches: [
      { id: "abs-black", name: "Black", hex: "#1B1C1F", finish: "matte", availableInStudio: true },
      { id: "abs-grey", name: "Grey", hex: "#646870", finish: "matte", availableInStudio: true },
      { id: "abs-white", name: "White", hex: "#EAE6DD", finish: "satin", availableInStudio: true },
      { id: "abs-red", name: "Red", hex: "#B92C25", finish: "satin", availableInStudio: true },
      { id: "abs-blue", name: "Blue", hex: "#2A4F7C", finish: "satin", availableInStudio: true },
    ],
    defaultSwatchId: "abs-black",
    workerFilamentPresetId: "susi_abs_generic_04",
    ratePerGramPaise: 600,
    studioEnabled: true,
  },
  {
    id: "asa-outdoor",
    code: "ASA",
    technology: "fdm",
    name: "ASA",
    shortLabel: "ASA",
    inventoryStatus: "development_sample",
    summary:
      "UV-stabilized, weatherproof thermoplastic engineered for outdoor enclosures, automotive exteriors, and harsh sun exposure.",
    everydayUses: [
      "Outdoor sensor housings, drone mounts, and rooftop brackets",
      "Automotive exterior trim and weather-exposed hardware",
      "Long-life functional parts exposed to Indian summer heat & UV",
    ],
    finishDescription:
      "Low-glare finish that holds colour without chalking outdoors.",
    limitations: [
      "Requires enclosed chamber printing and slower cooling on delicate overhangs",
      "Higher material cost than PLA/PETG for indoor-only decorative objects",
    ],
    heatResistanceNote: "Outdoor UV & heat rated (up to ~100 °C)",
    strengthProfile: "UV-resistant, weatherproof, rigid & tough",
    swatches: [
      { id: "asa-black", name: "Black", hex: "#191B1E", finish: "matte", availableInStudio: true },
      { id: "asa-slate", name: "Slate Grey", hex: "#5A5F68", finish: "matte", availableInStudio: true },
      { id: "asa-white", name: "White", hex: "#EFECE6", finish: "matte", availableInStudio: true },
      { id: "asa-orange", name: "Orange", hex: "#EA5819", finish: "matte", availableInStudio: true },
      { id: "asa-olive", name: "Olive", hex: "#545D47", finish: "matte", availableInStudio: true },
    ],
    defaultSwatchId: "asa-black",
    workerFilamentPresetId: "susi_asa_generic_04",
    ratePerGramPaise: 680,
    studioEnabled: true,
  },
  {
    id: "tpu-95a",
    code: "TPU",
    technology: "fdm",
    name: "TPU",
    shortLabel: "TPU",
    inventoryStatus: "development_sample",
    summary:
      "Semi-flexible elastomer combining grip with high tear and impact resistance.",
    everydayUses: [
      "Shock-absorbing bumpers, protective sleeves, and drone landing pads",
      "Custom gaskets, seals, cable grommets, and vibration dampers",
      "Wearable straps and soft-touch ergonomic grips",
    ],
    finishDescription:
      "Tactile flexible finish with high abrasion resistance.",
    limitations: [
      "Prints slower than rigid polymers; complex steep overhangs are harder to support",
      "Not suitable for rigid load-bearing structural brackets",
    ],
    heatResistanceNote: "Flexible ambient use (up to ~70 °C)",
    strengthProfile: "Elastic, impact-absorbing, high grip",
    swatches: [
      { id: "tpu-black", name: "Black", hex: "#1D1E21", finish: "semi-gloss", availableInStudio: true },
      { id: "tpu-grey", name: "Grey", hex: "#595E66", finish: "semi-gloss", availableInStudio: true },
      { id: "tpu-orange", name: "Orange", hex: "#F25D1A", finish: "semi-gloss", availableInStudio: true },
      { id: "tpu-clear", name: "Clear", hex: "#DCE0E5", finish: "semi-gloss", availableInStudio: true },
    ],
    defaultSwatchId: "tpu-black",
    workerFilamentPresetId: "susi_tpu_generic_04",
    ratePerGramPaise: 750,
    studioEnabled: true,
  },
  {
    id: "pa-cf-nylon",
    code: "PA-CF",
    technology: "fdm",
    name: "PA-CF",
    shortLabel: "PA-CF",
    inventoryStatus: "development_sample",
    summary:
      "Carbon-fiber reinforced nylon delivering exceptional stiffness-to-weight ratio and high thermal stability.",
    everydayUses: [
      "Robotics arms, drone frames, and high-load mechanical brackets",
      "Lightweight production tooling, fixtures, and motor mounts",
      "High-temperature functional end-use engineering components",
    ],
    finishDescription:
      "Rich dark carbon-textured surface that conceals layer lines.",
    limitations: [
      "Available only in dark carbon/graphite tones due to fiber reinforcement",
      "Premium engineering material cost compared to standard polymers",
    ],
    heatResistanceNote: "Industrial thermal stability (up to ~140 °C)",
    strengthProfile: "Ultra-stiff, lightweight, high strength",
    swatches: [
      { id: "pacf-black", name: "Carbon Black", hex: "#1A1B1E", finish: "matte", availableInStudio: true },
      { id: "pacf-graphite", name: "Graphite", hex: "#383B42", finish: "matte", availableInStudio: true },
    ],
    defaultSwatchId: "pacf-black",
    workerFilamentPresetId: "susi_pacf_generic_04",
    ratePerGramPaise: 1400,
    studioEnabled: true,
  },
  {
    id: "resin-8k-standard",
    code: "RESIN",
    technology: "resin",
    name: "Standard Resin",
    shortLabel: "Standard Resin",
    inventoryStatus: "development_sample",
    summary:
      "405 nm UV photopolymer cured at 30–50 µm for ultra-smooth surfaces and fine micro-detail.",
    everydayUses: [
      "Collectible figurines, miniatures, and sculpted busts",
      "Jewelry masters, cosmetic bottle cap prototypes, and presentation models",
      "Fine-feature enclosures and organic curves without visible layer lines",
    ],
    finishDescription:
      "Ultra-smooth isotropic surface with sharp detail after UV wash & cure.",
    limitations: [
      "Standard resin is more brittle than tough resin if dropped onto hard floors",
      "Resin jobs are reviewed manually by our bench for hollowing & support placement",
    ],
    heatResistanceNote: "Indoor display & prototype use (up to ~60 °C)",
    strengthProfile: "Razor-sharp detail, smooth finish",
    swatches: [
      { id: "resin-space-grey", name: "Grey", hex: "#6F747C", finish: "matte", availableInStudio: true },
      { id: "resin-obsidian", name: "Black", hex: "#1C1E22", finish: "satin", availableInStudio: true },
      { id: "resin-ivory", name: "Ivory", hex: "#E8E2D5", finish: "matte", availableInStudio: true },
      { id: "resin-clear", name: "Clear", hex: "#D4E0EC", finish: "semi-gloss", availableInStudio: true },
    ],
    defaultSwatchId: "resin-space-grey",
    workerFilamentPresetId: "resin_8k_standard",
    ratePerGramPaise: 1100,
    studioEnabled: true,
  },
  {
    id: "resin-abs-like",
    code: "TOUGH RESIN",
    technology: "resin",
    name: "Tough Resin",
    shortLabel: "Tough Resin",
    inventoryStatus: "development_sample",
    summary:
      "Impact-resistant engineering photopolymer pairing smooth resin surface fidelity with snap-fit mechanical toughness.",
    everydayUses: [
      "Precision snap-fit housings, medical/assistive device shells, and clips",
      "Functional product prototypes requiring smooth aesthetic finishes",
      "Small-batch precision components with tight tolerances",
    ],
    finishDescription:
      "Clean low-sheen finish ready for priming, painting, or direct assembly.",
    limitations: [
      "Requires studio hollowing & drain-hole review on bulky solid parts",
      "Slightly softer under sustained high heat than enclosed ABS/ASA",
    ],
    heatResistanceNote: "Functional ambient use (up to ~70 °C)",
    strengthProfile: "Impact-resistant, smooth, tight tolerances",
    swatches: [
      { id: "tough-slate", name: "Dark Slate", hex: "#3D424A", finish: "matte", availableInStudio: true },
      { id: "tough-black", name: "Black", hex: "#1B1D20", finish: "matte", availableInStudio: true },
      { id: "tough-grey", name: "Grey", hex: "#8B9098", finish: "matte", availableInStudio: true },
      { id: "tough-smoke", name: "Smoke", hex: "#4A525E", finish: "semi-gloss", availableInStudio: true },
    ],
    defaultSwatchId: "tough-slate",
    workerFilamentPresetId: "resin_abs_like",
    ratePerGramPaise: 1350,
    studioEnabled: true,
  },
];

export function getMaterialById(id: string | null | undefined): MaterialSpec | undefined {
  if (!id) return undefined;
  return MATERIALS.find((m) => m.id === id);
}

export function getStudioMaterials(): MaterialSpec[] {
  return MATERIALS.filter((m) => m.studioEnabled);
}
