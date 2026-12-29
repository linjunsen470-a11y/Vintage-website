export type BaleCategory = "hoodies" | "trousers" | "mixed";
export type BaleTier = "trial" | "style" | "standard";
export type ShippingMethod = "air_ddp" | "sea_truck_ddp";
export type DestinationRegion = "US" | "EU" | "UK";

export interface DeliveryCountryOption {
  code: string;
  name: string;
  region: DestinationRegion;
}

export const DELIVERY_COUNTRIES: DeliveryCountryOption[] = [
  { code: "US", name: "United States", region: "US" },
  { code: "GB", name: "United Kingdom", region: "UK" },
  { code: "AT", name: "Austria", region: "EU" },
  { code: "BE", name: "Belgium", region: "EU" },
  { code: "BG", name: "Bulgaria", region: "EU" },
  { code: "HR", name: "Croatia", region: "EU" },
  { code: "CY", name: "Cyprus", region: "EU" },
  { code: "CZ", name: "Czechia", region: "EU" },
  { code: "DK", name: "Denmark", region: "EU" },
  { code: "EE", name: "Estonia", region: "EU" },
  { code: "FI", name: "Finland", region: "EU" },
  { code: "FR", name: "France", region: "EU" },
  { code: "DE", name: "Germany", region: "EU" },
  { code: "GR", name: "Greece", region: "EU" },
  { code: "HU", name: "Hungary", region: "EU" },
  { code: "IE", name: "Ireland", region: "EU" },
  { code: "IT", name: "Italy", region: "EU" },
  { code: "LV", name: "Latvia", region: "EU" },
  { code: "LT", name: "Lithuania", region: "EU" },
  { code: "LU", name: "Luxembourg", region: "EU" },
  { code: "MT", name: "Malta", region: "EU" },
  { code: "NL", name: "Netherlands", region: "EU" },
  { code: "PL", name: "Poland", region: "EU" },
  { code: "PT", name: "Portugal", region: "EU" },
  { code: "RO", name: "Romania", region: "EU" },
  { code: "SK", name: "Slovakia", region: "EU" },
  { code: "SI", name: "Slovenia", region: "EU" },
  { code: "ES", name: "Spain", region: "EU" },
  { code: "SE", name: "Sweden", region: "EU" },
];

export interface SizeDistributionBucket {
  size: "S" | "M" | "L" | "XL" | "XXL";
  percent: number;
  /** Flat-laid measurement guide converted to US/EU shop sizing */
  flatSpec: string;
}

export interface GradeBreakdown {
  gradeACleanPct: number;
  vintageFadePatinaPct: number;
  minorWearRepairablePct: number;
}

export interface BaleProduct {
  id: string;
  slug: string;
  skuCode: string;
  title: string;
  subtitle: string;
  category: BaleCategory;
  tier: BaleTier;
  weightKg: number;
  pieceCountMin: number;
  pieceCountMax: number;
  grade: "Grade A" | "Cream / Grade A" | "Grade A/B";
  /** Ex-factory base price in USD (reference for 200kg+ wholesale buyers) */
  exFactoryUsd: number;
  /** Total Air DDP (8-12 business days, duties & customs paid) in USD */
  airDdpUsd: number;
  /** Total Sea-Truck DDP (20-35 calendar days, duties & customs paid) in USD */
  seaDdpUsd: number;
  stockCount: number;
  eraRange: string;
  fabricSpec: string;
  heroImage: string;
  galleryImages: string[];
  unboxingClipId: string;
  unboxingDuration: string;
  unboxingSummary: string;
  sizeDistribution: SizeDistributionBucket[];
  gradeBreakdown: GradeBreakdown;
  highlights: string[];
  inspectionNotes: string;
  featured: boolean;
  active?: boolean;
}

export interface UnboxingEvidenceClip {
  id: string;
  lotCode: string;
  title: string;
  weightKg: number;
  pieceCount: number;
  duration: string;
  recordedDate: string;
  destination: string;
  posterImage: string;
  baleSlug: string;
  notes: string;
}

export const WHATSAPP_FACTORY_NUMBER =
  (process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? "").replace(/\D/g, "") ||
  "8613800138000";

export function buildWhatsAppUrl(message: string): string {
  if (process.env.NEXT_PUBLIC_READ_ONLY_PREVIEW === "true") return "#preview";
  return `https://wa.me/${WHATSAPP_FACTORY_NUMBER}?text=${encodeURIComponent(message)}`;
}

export const REGION_FREIGHT_ADJUSTMENT_USD: Record<DestinationRegion, number> = {
  US: 0,
  EU: 12,
  UK: 15,
};

export interface DdpCalculation {
  method: ShippingMethod;
  region: DestinationRegion;
  quantity: number;
  totalWeightKg: number;
  estimatedPiecesMin: number;
  estimatedPiecesMax: number;
  averagePieces: number;
  unitTotalUsd: number;
  subtotalUsd: number;
  landedPerPieceAvgUsd: number;
  landedPerPieceLowUsd: number;
  landedPerPieceHighUsd: number;
  airSavingsWithSeaUsd: number;
  transitLabel: string;
  trialCreditEligibleUsd: number;
}

export function calculateDdpPricing(
  product: Pick<
    BaleProduct,
    "weightKg" | "pieceCountMin" | "pieceCountMax" | "airDdpUsd" | "seaDdpUsd" | "tier"
  >,
  method: ShippingMethod,
  region: DestinationRegion,
  quantity: number = 1
): DdpCalculation {
  const safeQty = Math.max(1, Math.min(20, Math.floor(quantity)));
  const regionAdj = REGION_FREIGHT_ADJUSTMENT_USD[region];
  const baseUnitUsd =
    method === "air_ddp" ? product.airDdpUsd : product.seaDdpUsd;
  const unitTotalUsd = baseUnitUsd + regionAdj;
  const subtotalUsd = unitTotalUsd * safeQty;
  const totalWeightKg = product.weightKg * safeQty;
  const estimatedPiecesMin = product.pieceCountMin * safeQty;
  const estimatedPiecesMax = product.pieceCountMax * safeQty;
  const averagePieces = Math.round(
    (estimatedPiecesMin + estimatedPiecesMax) / 2
  );

  const airUnitTotal = product.airDdpUsd + regionAdj;
  const seaUnitTotal = product.seaDdpUsd + regionAdj;
  const airSavingsWithSeaUsd = Math.max(0, (airUnitTotal - seaUnitTotal) * safeQty);

  const trialCreditEligibleUsd =
    product.tier === "trial"
      ? Math.min(subtotalUsd, 350)
      : 0;

  return {
    method,
    region,
    quantity: safeQty,
    totalWeightKg,
    estimatedPiecesMin,
    estimatedPiecesMax,
    averagePieces,
    unitTotalUsd,
    subtotalUsd,
    landedPerPieceAvgUsd: subtotalUsd / Math.max(1, averagePieces),
    landedPerPieceLowUsd: subtotalUsd / Math.max(1, estimatedPiecesMax),
    landedPerPieceHighUsd: subtotalUsd / Math.max(1, estimatedPiecesMin),
    airSavingsWithSeaUsd,
    transitLabel:
      method === "air_ddp"
        ? "8–12 business days · Door-to-door Air DDP"
        : "20–35 calendar days · Door-to-door Sea-Truck DDP",
    trialCreditEligibleUsd,
  };
}

export function formatUsd(amount: number, decimals = 0): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(amount);
}

export function getTierLabel(tier: BaleTier): string {
  switch (tier) {
    case "trial":
      return "Trial Bale (15–20 kg)";
    case "style":
      return "Style Bale (25 kg)";
    case "standard":
      return "Standard Export Bale (45 kg)";
  }
}

export const INITIAL_BALE_CATALOG: BaleProduct[] = [
  {
    id: "bale-hd-18a",
    slug: "heavyweight-90s-hoodies-trial-18kg",
    skuCode: "RTG-HD-18A",
    title: "90s Heavyweight Pullover Hoodies",
    subtitle: "Boxy 420–500 gsm cotton fleece, washed neutrals & forest tones",
    category: "hoodies",
    tier: "trial",
    weightKg: 18,
    pieceCountMin: 28,
    pieceCountMax: 32,
    grade: "Grade A",
    exFactoryUsd: 228,
    airDdpUsd: 398,
    seaDdpUsd: 278,
    stockCount: 9,
    eraRange: "1992–2004",
    fabricSpec: "80/20 & 100% heavyweight cotton fleece, 420–500 gsm",
    heroImage: "/images/hoodies-heavyweight-bale.jpg",
    galleryImages: [
      "/images/hoodies-heavyweight-bale.jpg",
      "/images/grading-flatlay-measure.jpg",
      "/images/hero-bale-warehouse.jpg",
    ],
    unboxingClipId: "clip-lot-408",
    unboxingDuration: "02:14",
    unboxingSummary:
      "Full 18 kg bale broken open on camera: 30 hoodies counted, 28 clean Grade A, 2 subtle sleeve fades.",
    sizeDistribution: [
      { size: "S", percent: 10, flatSpec: 'Pit-to-pit 21–22" (53–56 cm)' },
      { size: "M", percent: 25, flatSpec: 'Pit-to-pit 22.5–23.5" (57–60 cm)' },
      { size: "L", percent: 35, flatSpec: 'Pit-to-pit 24–25.5" (61–65 cm)' },
      { size: "XL", percent: 22, flatSpec: 'Pit-to-pit 26–27.5" (66–70 cm)' },
      { size: "XXL", percent: 8, flatSpec: 'Pit-to-pit 28"+ (71+ cm)' },
    ],
    gradeBreakdown: {
      gradeACleanPct: 86,
      vintageFadePatinaPct: 12,
      minorWearRepairablePct: 2,
    },
    highlights: [
      "Zero thin poly-blend promotional blanks — hand-pulled for dense ribbing and boxy drape",
      "Sorted strictly by flat-laid chest width (pit-to-pit), ignoring shrunken or Asian neck tags",
      "Up to $350 toward your first 200 kg+ order after trial verification",
    ],
    inspectionNotes:
      "Every hoodie is laid flat, checked for zipper/cuff integrity, pit-to-pit measured, and filmed before strapping.",
    featured: true,
  },
  {
    id: "bale-hd-25z",
    slug: "washed-zip-hoodies-style-25kg",
    skuCode: "RTG-HD-25Z",
    title: "Sun-Faded & Garment-Dyed Zip Hoodies",
    subtitle: "Heavy metal-zipper full-zips in charcoal, moss, navy & oatmeal",
    category: "hoodies",
    tier: "style",
    weightKg: 25,
    pieceCountMin: 40,
    pieceCountMax: 46,
    grade: "Cream / Grade A",
    exFactoryUsd: 340,
    airDdpUsd: 565,
    seaDdpUsd: 405,
    stockCount: 6,
    eraRange: "1994–2006",
    fabricSpec: "Heavy brushed cotton fleece with brass/aluminum YKK & Talon zips",
    heroImage: "/images/hoodies-collegiate-stack.jpg",
    galleryImages: [
      "/images/hoodies-collegiate-stack.jpg",
      "/images/hoodies-heavyweight-bale.jpg",
      "/images/grading-flatlay-measure.jpg",
    ],
    unboxingClipId: "clip-lot-412",
    unboxingDuration: "02:48",
    unboxingSummary:
      "43 full-zip hoodies pulled live: zipper tracks tested individually on camera before compression.",
    sizeDistribution: [
      { size: "S", percent: 12, flatSpec: 'Pit-to-pit 21–22" (53–56 cm)' },
      { size: "M", percent: 28, flatSpec: 'Pit-to-pit 22.5–23.5" (57–60 cm)' },
      { size: "L", percent: 34, flatSpec: 'Pit-to-pit 24–25.5" (61–65 cm)' },
      { size: "XL", percent: 20, flatSpec: 'Pit-to-pit 26–27.5" (66–70 cm)' },
      { size: "XXL", percent: 6, flatSpec: 'Pit-to-pit 28"+ (71+ cm)' },
    ],
    gradeBreakdown: {
      gradeACleanPct: 84,
      vintageFadePatinaPct: 14,
      minorWearRepairablePct: 2,
    },
    highlights: [
      "Every metal zipper track is zipped and verified smooth during bench grading",
      "Natural sun-fade patina prized by EU/US brick-and-mortar and Depop/Vinted curators",
      "No broken sliders, missing pull tabs, or paint-splattered rejects",
    ],
    inspectionNotes:
      "Zipper pulls and seam stitching checked twice; packed in moisture-sealed double poly liner.",
    featured: true,
  },
  {
    id: "bale-tr-20dk",
    slug: "double-knee-work-trousers-20kg",
    skuCode: "RTG-TR-20DK",
    title: "Double-Knee Duck & Carpenter Trousers",
    subtitle: "Heavy 12 oz duck canvas, utility loops & honest workwear fade",
    category: "trousers",
    tier: "trial",
    weightKg: 20,
    pieceCountMin: 24,
    pieceCountMax: 28,
    grade: "Grade A",
    exFactoryUsd: 260,
    airDdpUsd: 445,
    seaDdpUsd: 315,
    stockCount: 7,
    eraRange: "1990–2008",
    fabricSpec: "12 oz ring-spun duck canvas & heavy cotton twill",
    heroImage: "/images/trousers-workwear-bale.jpg",
    galleryImages: [
      "/images/trousers-workwear-bale.jpg",
      "/images/cargo-fatigue-trousers.jpg",
      "/images/inspection-video-still.jpg",
    ],
    unboxingClipId: "clip-lot-415",
    unboxingDuration: "02:31",
    unboxingSummary:
      "26 heavy duck & carpenter trousers unstrapped: waist W30–W38 tape-measured flat on bench.",
    sizeDistribution: [
      { size: "S", percent: 10, flatSpec: 'Waist W28–W30 (71–76 cm)' },
      { size: "M", percent: 30, flatSpec: 'Waist W31–W33 (79–84 cm)' },
      { size: "L", percent: 36, flatSpec: 'Waist W34–W36 (86–91 cm)' },
      { size: "XL", percent: 18, flatSpec: 'Waist W38 (96 cm)' },
      { size: "XXL", percent: 6, flatSpec: 'Waist W40 (102 cm)' },
    ],
    gradeBreakdown: {
      gradeACleanPct: 78,
      vintageFadePatinaPct: 19,
      minorWearRepairablePct: 3,
    },
    highlights: [
      "Warm camel, brown duck, washed black, and moss canvas palette",
      "Measured across flat waist x2 — zero mislabeled shrinkage surprises",
      "Light knee fading included for character; structural blowouts removed at source",
    ],
    inspectionNotes:
      "Crotch seams, rivets, and fly zippers verified intact before filming.",
    featured: true,
  },
  {
    id: "bale-tr-25dn",
    slug: "90s-wide-leg-denim-25kg",
    skuCode: "RTG-TR-25DN",
    title: "90s Loose & Baggy Indigo Denim",
    subtitle: "Relaxed straight & wide-leg 13–14.5 oz vintage cotton denim",
    category: "trousers",
    tier: "style",
    weightKg: 25,
    pieceCountMin: 34,
    pieceCountMax: 38,
    grade: "Grade A",
    exFactoryUsd: 310,
    airDdpUsd: 535,
    seaDdpUsd: 375,
    stockCount: 11,
    eraRange: "1991–2003",
    fabricSpec: "100% non-stretch 13–14.5 oz indigo & washed black denim",
    heroImage: "/images/denim-corduroy-stack.jpg",
    galleryImages: [
      "/images/denim-corduroy-stack.jpg",
      "/images/trousers-workwear-bale.jpg",
      "/images/hero-bale-warehouse.jpg",
    ],
    unboxingClipId: "clip-lot-419",
    unboxingDuration: "02:56",
    unboxingSummary:
      "36 pairs of non-stretch 90s wide & relaxed straight denim pulled from a 25 kg style bale.",
    sizeDistribution: [
      { size: "S", percent: 12, flatSpec: 'Waist W28–W30 · Hem 8.2"+' },
      { size: "M", percent: 32, flatSpec: 'Waist W31–W33 · Hem 8.5"+' },
      { size: "L", percent: 34, flatSpec: 'Waist W34–W36 · Hem 8.8"+' },
      { size: "XL", percent: 16, flatSpec: 'Waist W38 · Hem 9.0"+' },
      { size: "XXL", percent: 6, flatSpec: 'Waist W40 · Hem 9.2"+' },
    ],
    gradeBreakdown: {
      gradeACleanPct: 88,
      vintageFadePatinaPct: 10,
      minorWearRepairablePct: 2,
    },
    highlights: [
      "Strictly 100% rigid cotton denim — zero elastane skinny cuts or low-rise mall jeans",
      "Curated leg opening ≥ 21 cm (8.25 in) flat for current EU/US shop demand",
      "Stonewash indigo, medium fade, and charcoal black wash mix",
    ],
    inspectionNotes:
      "Sorted by leg opening and rise first, then waist-verified with cloth tape.",
    featured: true,
  },
  {
    id: "bale-hd-45cl",
    slug: "collegiate-athletic-hoodies-45kg",
    skuCode: "RTG-HD-45CL",
    title: "Collegiate & Athletic Fleece Hoodies",
    subtitle: "Reverse-weave style & campus athletic pulls for high-margin racks",
    category: "hoodies",
    tier: "standard",
    weightKg: 45,
    pieceCountMin: 74,
    pieceCountMax: 82,
    grade: "Grade A",
    exFactoryUsd: 495,
    airDdpUsd: 885,
    seaDdpUsd: 595,
    stockCount: 5,
    eraRange: "1990–2005",
    fabricSpec: "Cross-grain & heavy cotton-poly athletic fleece, 380–480 gsm",
    heroImage: "/images/hoodies-collegiate-stack.jpg",
    galleryImages: [
      "/images/hoodies-collegiate-stack.jpg",
      "/images/inspection-video-still.jpg",
      "/images/hoodies-heavyweight-bale.jpg",
    ],
    unboxingClipId: "clip-lot-422",
    unboxingDuration: "03:18",
    unboxingSummary:
      "45 kg export bale breakdown: 78 collegiate & athletic fleece hoodies sorted by print & size.",
    sizeDistribution: [
      { size: "S", percent: 8, flatSpec: 'Pit-to-pit 21–22" (53–56 cm)' },
      { size: "M", percent: 26, flatSpec: 'Pit-to-pit 22.5–23.5" (57–60 cm)' },
      { size: "L", percent: 38, flatSpec: 'Pit-to-pit 24–25.5" (61–65 cm)' },
      { size: "XL", percent: 22, flatSpec: 'Pit-to-pit 26–27.5" (66–70 cm)' },
      { size: "XXL", percent: 6, flatSpec: 'Pit-to-pit 28"+ (71+ cm)' },
    ],
    gradeBreakdown: {
      gradeACleanPct: 85,
      vintageFadePatinaPct: 12,
      minorWearRepairablePct: 3,
    },
    highlights: [
      "Our lowest landed cost per piece on Sea-Truck DDP (~$7.63/pc average)",
      "Embroidered tackle-twill, cracked plastisol collegiate arches, and varsity numerals",
      "Balanced core colors: heather grey, forest green, navy, burgundy, and faded black",
    ],
    inspectionNotes:
      "Print cracking kept authentic; peeling heat-transfer vinyl and corporate promo hoodies excluded.",
    featured: true,
  },
  {
    id: "bale-mx-15st",
    slug: "hoodie-trouser-starter-split-15kg",
    skuCode: "RTG-MX-15ST",
    title: "Shop Starter Split: Hoodies + Work Trousers",
    subtitle: "50/50 trial bale designed for first-time buyers verifying our grading",
    category: "mixed",
    tier: "trial",
    weightKg: 15,
    pieceCountMin: 21,
    pieceCountMax: 25,
    grade: "Cream / Grade A",
    exFactoryUsd: 215,
    airDdpUsd: 358,
    seaDdpUsd: 258,
    stockCount: 14,
    eraRange: "1992–2006",
    fabricSpec: "420+ gsm cotton fleece hoodies + 12–14 oz denim & duck canvas trousers",
    heroImage: "/images/hero-bale-warehouse.jpg",
    galleryImages: [
      "/images/hero-bale-warehouse.jpg",
      "/images/hoodies-heavyweight-bale.jpg",
      "/images/trousers-workwear-bale.jpg",
    ],
    unboxingClipId: "clip-lot-408",
    unboxingDuration: "02:05",
    unboxingSummary:
      "12 heavyweight hoodies + 11 work/denim trousers weighed at 15.2 kg on floor scale.",
    sizeDistribution: [
      { size: "S", percent: 10, flatSpec: 'Tops 21.5" / Bottoms W30' },
      { size: "M", percent: 30, flatSpec: 'Tops 23" / Bottoms W32' },
      { size: "L", percent: 35, flatSpec: 'Tops 25" / Bottoms W34–36' },
      { size: "XL", percent: 20, flatSpec: 'Tops 27" / Bottoms W38' },
      { size: "XXL", percent: 5, flatSpec: 'Tops 28.5" / Bottoms W40' },
    ],
    gradeBreakdown: {
      gradeACleanPct: 90,
      vintageFadePatinaPct: 9,
      minorWearRepairablePct: 1,
    },
    highlights: [
      "Lowest cash outlay to test both hoodie and trouser lines in one Air DDP parcel",
      "Ships with full flat-measurement tally sheet clipped inside the bale",
      "Ask about verified trial credit of up to $350 on your first 200 kg+ order",
    ],
    inspectionNotes:
      "Packed 50% heavyweight pullover/zip hoodies and 50% double-knee/90s denim trousers by weight.",
    featured: true,
  },
  {
    id: "bale-hd-25wk",
    slug: "workwear-canvas-hoodies-25kg",
    skuCode: "RTG-HD-25WK",
    title: "Thermal-Lined & Workwear Fleece Hoodies",
    subtitle: "Waffle-lined heavyweight zip & pullover jobsite hoodies",
    category: "hoodies",
    tier: "style",
    weightKg: 25,
    pieceCountMin: 30,
    pieceCountMax: 35,
    grade: "Grade A/B",
    exFactoryUsd: 330,
    airDdpUsd: 555,
    seaDdpUsd: 395,
    stockCount: 4,
    eraRange: "1990–2007",
    fabricSpec: "Heavy cotton fleece with thermal waffle lining & brass zippers",
    heroImage: "/images/grading-flatlay-measure.jpg",
    galleryImages: [
      "/images/grading-flatlay-measure.jpg",
      "/images/hoodies-heavyweight-bale.jpg",
    ],
    unboxingClipId: "clip-lot-412",
    unboxingDuration: "02:39",
    unboxingSummary:
      "32 thick thermal-lined hoodies inspected: distressed patina and intact waffle linings.",
    sizeDistribution: [
      { size: "S", percent: 6, flatSpec: 'Pit-to-pit 21.5–22.5" (55–57 cm)' },
      { size: "M", percent: 22, flatSpec: 'Pit-to-pit 23–24" (58–61 cm)' },
      { size: "L", percent: 38, flatSpec: 'Pit-to-pit 24.5–26" (62–66 cm)' },
      { size: "XL", percent: 24, flatSpec: 'Pit-to-pit 26.5–28" (67–71 cm)' },
      { size: "XXL", percent: 10, flatSpec: 'Pit-to-pit 28.5"+ (72+ cm)' },
    ],
    gradeBreakdown: {
      gradeACleanPct: 72,
      vintageFadePatinaPct: 22,
      minorWearRepairablePct: 6,
    },
    highlights: [
      "Heavier per-piece weight (~750 g avg) — high resale ceiling in US/EU workwear niches",
      "Honest Grade A/B disclosure: up to 6% light cuff fray or faint shop marks",
      "Muted earth tones: charcoal, moss, navy, bark brown, and faded crimson",
    ],
    inspectionNotes:
      "Thermal linings checked for tears; heavy oil stains strictly rejected.",
    featured: false,
  },
  {
    id: "bale-hd-20gr",
    slug: "oversized-graphic-hoodies-20kg",
    skuCode: "RTG-HD-20GR",
    title: "Oversized Street & Graphic Hoodies",
    subtitle: "90s/Y2K boxy skate, outdoors & archival screen-print hoodies",
    category: "hoodies",
    tier: "trial",
    weightKg: 20,
    pieceCountMin: 32,
    pieceCountMax: 36,
    grade: "Grade A",
    exFactoryUsd: 245,
    airDdpUsd: 430,
    seaDdpUsd: 300,
    stockCount: 8,
    eraRange: "1995–2008",
    fabricSpec: "Mid-to-heavy cotton fleece, 360–440 gsm, screen-printed & embroidered",
    heroImage: "/images/hoodies-heavyweight-bale.jpg",
    galleryImages: [
      "/images/hoodies-heavyweight-bale.jpg",
      "/images/hoodies-collegiate-stack.jpg",
    ],
    unboxingClipId: "clip-lot-408",
    unboxingDuration: "02:22",
    unboxingSummary:
      "34 graphic hoodies spread across sorting bench showing back hits and boxy fits.",
    sizeDistribution: [
      { size: "S", percent: 8, flatSpec: 'Pit-to-pit 21.5–22" (55–56 cm)' },
      { size: "M", percent: 24, flatSpec: 'Pit-to-pit 22.5–24" (57–61 cm)' },
      { size: "L", percent: 38, flatSpec: 'Pit-to-pit 24.5–26" (62–66 cm)' },
      { size: "XL", percent: 24, flatSpec: 'Pit-to-pit 26.5–27.5" (67–70 cm)' },
      { size: "XXL", percent: 6, flatSpec: 'Pit-to-pit 28"+ (71+ cm)' },
    ],
    gradeBreakdown: {
      gradeACleanPct: 86,
      vintageFadePatinaPct: 11,
      minorWearRepairablePct: 3,
    },
    highlights: [
      "Curated for bold back graphics, outdoor heritage motifs, and boxy drop shoulders",
      "Zero dated fast-fashion slogans or peeling heat-press transfers",
      "Strong L/XL bias tailored to oversized European & North American buyers",
    ],
    inspectionNotes:
      "Front and back prints laid face-up during pre-shipment inspection video.",
    featured: false,
  },
  {
    id: "bale-hd-45bl",
    slug: "blank-french-terry-hoodies-45kg",
    skuCode: "RTG-HD-45BL",
    title: "Vintage Blank & Loopback Hoodies",
    subtitle: "Clean unbranded pigment-dyed blanks for dye-houses & streetwear labels",
    category: "hoodies",
    tier: "standard",
    weightKg: 45,
    pieceCountMin: 78,
    pieceCountMax: 86,
    grade: "Grade A",
    exFactoryUsd: 460,
    airDdpUsd: 845,
    seaDdpUsd: 560,
    stockCount: 6,
    eraRange: "1993–2007",
    fabricSpec: "100% cotton loopback terry & heavy fleece blanks, 380–460 gsm",
    heroImage: "/images/grading-flatlay-measure.jpg",
    galleryImages: [
      "/images/grading-flatlay-measure.jpg",
      "/images/hero-bale-warehouse.jpg",
    ],
    unboxingClipId: "clip-lot-422",
    unboxingDuration: "03:04",
    unboxingSummary:
      "82 unbranded cotton blanks sorted by tone — ideal base stock for embroidery or rework studios.",
    sizeDistribution: [
      { size: "S", percent: 12, flatSpec: 'Pit-to-pit 21–22" (53–56 cm)' },
      { size: "M", percent: 28, flatSpec: 'Pit-to-pit 22.5–23.5" (57–60 cm)' },
      { size: "L", percent: 34, flatSpec: 'Pit-to-pit 24–25.5" (61–65 cm)' },
      { size: "XL", percent: 20, flatSpec: 'Pit-to-pit 26–27.5" (66–70 cm)' },
      { size: "XXL", percent: 6, flatSpec: 'Pit-to-pit 28"+ (71+ cm)' },
    ],
    gradeBreakdown: {
      gradeACleanPct: 91,
      vintageFadePatinaPct: 8,
      minorWearRepairablePct: 1,
    },
    highlights: [
      "Under $6.90/pc landed via Sea-Truck DDP — favorite of cut-and-sew & screen-print studios",
      "Free of chest logos or loud sleeve prints; uniform neutral wash palette",
      "Pre-washed and shrunk by age, so studio re-dyeing holds true measurements",
    ],
    inspectionNotes:
      "Checked under daylight lamps for collar discoloration or bleach spots.",
    featured: false,
  },
  {
    id: "bale-tr-25cg",
    slug: "military-cargo-fatigue-25kg",
    skuCode: "RTG-TR-25CG",
    title: "Surplus Ripstop Cargo & Fatigue Trousers",
    subtitle: "Olive drab, woodland & khaki utility cargos with bellows pockets",
    category: "trousers",
    tier: "style",
    weightKg: 25,
    pieceCountMin: 36,
    pieceCountMax: 42,
    grade: "Grade A",
    exFactoryUsd: 318,
    airDdpUsd: 540,
    seaDdpUsd: 382,
    stockCount: 8,
    eraRange: "1988–2006",
    fabricSpec: "Cotton ripstop, sateen OG-107 style & heavy herringbone twill",
    heroImage: "/images/cargo-fatigue-trousers.jpg",
    galleryImages: [
      "/images/cargo-fatigue-trousers.jpg",
      "/images/trousers-workwear-bale.jpg",
    ],
    unboxingClipId: "clip-lot-415",
    unboxingDuration: "02:44",
    unboxingSummary:
      "39 cargo and baker fatigue trousers unpacked: olive, khaki, charcoal & subtle camo.",
    sizeDistribution: [
      { size: "S", percent: 14, flatSpec: 'Waist W28–W30 (71–76 cm)' },
      { size: "M", percent: 32, flatSpec: 'Waist W31–W33 (79–84 cm)' },
      { size: "L", percent: 34, flatSpec: 'Waist W34–W36 (86–91 cm)' },
      { size: "XL", percent: 15, flatSpec: 'Waist W38 (96 cm)' },
      { size: "XXL", percent: 5, flatSpec: 'Waist W40 (102 cm)' },
    ],
    gradeBreakdown: {
      gradeACleanPct: 86,
      vintageFadePatinaPct: 12,
      minorWearRepairablePct: 2,
    },
    highlights: [
      "True straight & wide utility silhouettes with working waist tabs and ankle drawcords",
      "Mix of M-65 field inspired cargos, baker fatigues, and Japanese/EU surplus twills",
      "Hardware check: pocket snaps, buttons, and drawstring tunnels intact",
    ],
    inspectionNotes:
      "Waist adjusters opened to full width before tape-measuring flat waist.",
    featured: false,
  },
  {
    id: "bale-tr-18cd",
    slug: "pleated-corduroy-trousers-18kg",
    skuCode: "RTG-TR-18CD",
    title: "Wide-Wale Corduroy & Pleated Chinos",
    subtitle: "8-wale & 11-wale corduroy plus relaxed double-pleat cotton chinos",
    category: "trousers",
    tier: "trial",
    weightKg: 18,
    pieceCountMin: 28,
    pieceCountMax: 33,
    grade: "Cream / Grade A",
    exFactoryUsd: 232,
    airDdpUsd: 402,
    seaDdpUsd: 282,
    stockCount: 10,
    eraRange: "1989–2004",
    fabricSpec: "100% cotton 8–14 wale corduroy & combed heavyweight chino twill",
    heroImage: "/images/denim-corduroy-stack.jpg",
    galleryImages: [
      "/images/denim-corduroy-stack.jpg",
      "/images/cargo-fatigue-trousers.jpg",
    ],
    unboxingClipId: "clip-lot-419",
    unboxingDuration: "02:19",
    unboxingSummary:
      "31 wide-wale corduroys and relaxed chinos in espresso, forest, navy, and sand.",
    sizeDistribution: [
      { size: "S", percent: 12, flatSpec: 'Waist W28–W30 (71–76 cm)' },
      { size: "M", percent: 34, flatSpec: 'Waist W31–W33 (79–84 cm)' },
      { size: "L", percent: 34, flatSpec: 'Waist W34–W36 (86–91 cm)' },
      { size: "XL", percent: 16, flatSpec: 'Waist W38 (96 cm)' },
      { size: "XXL", percent: 4, flatSpec: 'Waist W40 (102 cm)' },
    ],
    gradeBreakdown: {
      gradeACleanPct: 90,
      vintageFadePatinaPct: 8,
      minorWearRepairablePct: 2,
    },
    highlights: [
      "Strong autumn/winter boutique seller across London, Berlin, Paris, and NYC",
      "No flattened seat pile or blown pocket bags — inspected against raking light",
      "Relaxed tapered & full-cut pleated leg profiles, zero slim-fit modern mall chinos",
    ],
    inspectionNotes:
      "Corduroy wale inspected at knees and seat; cuffs checked for heel drag.",
    featured: false,
  },
  {
    id: "bale-tr-45mx",
    slug: "vintage-denim-work-trousers-45kg",
    skuCode: "RTG-TR-45MX",
    title: "Core 90s Denim & Workwear Trousers Mix",
    subtitle: "High-turnover 45 kg export bale: 60% baggy denim, 40% duck & cargo",
    category: "trousers",
    tier: "standard",
    weightKg: 45,
    pieceCountMin: 64,
    pieceCountMax: 74,
    grade: "Grade A",
    exFactoryUsd: 485,
    airDdpUsd: 870,
    seaDdpUsd: 585,
    stockCount: 5,
    eraRange: "1990–2006",
    fabricSpec: "13–14.5 oz rigid denim, 12 oz duck canvas & ripstop cotton",
    heroImage: "/images/trousers-workwear-bale.jpg",
    galleryImages: [
      "/images/trousers-workwear-bale.jpg",
      "/images/denim-corduroy-stack.jpg",
      "/images/cargo-fatigue-trousers.jpg",
    ],
    unboxingClipId: "clip-lot-422",
    unboxingDuration: "03:32",
    unboxingSummary:
      "69 trousers pulled from a 45 kg export bale — 42 baggy denim + 27 workwear/cargo pants.",
    sizeDistribution: [
      { size: "S", percent: 10, flatSpec: 'Waist W28–W30 (71–76 cm)' },
      { size: "M", percent: 30, flatSpec: 'Waist W31–W33 (79–84 cm)' },
      { size: "L", percent: 36, flatSpec: 'Waist W34–W36 (86–91 cm)' },
      { size: "XL", percent: 18, flatSpec: 'Waist W38 (96 cm)' },
      { size: "XXL", percent: 6, flatSpec: 'Waist W40 (102 cm)' },
    ],
    gradeBreakdown: {
      gradeACleanPct: 84,
      vintageFadePatinaPct: 13,
      minorWearRepairablePct: 3,
    },
    highlights: [
      "Built for brick-and-mortar vintage stores needing fast bottom-rack replenishment",
      "Landed cost drops to ~$8.48/pc via Sea-Truck DDP with duties fully cleared",
      "Every pair waist-checked and bundled in 10-piece size stacks before baling",
    ],
    inspectionNotes:
      "Compressed in breathable woven poly-sack with external steel-free nylon strapping.",
    featured: false,
  },
];

export const UNBOXING_EVIDENCE_CLIPS: UnboxingEvidenceClip[] = [
  {
    id: "clip-lot-408",
    lotCode: "LOT #26-0408",
    title: "18 kg 90s Heavyweight Hoodies Trial Bale",
    weightKg: 18.2,
    pieceCount: 30,
    duration: "02:14",
    recordedDate: "Dec 2026",
    destination: "Brooklyn, NY · Air DDP (9d)",
    posterImage: "/images/hoodies-heavyweight-bale.jpg",
    baleSlug: "heavyweight-90s-hoodies-trial-18kg",
    notes: "Live scale verification (18.2 kg), uncut pull of all 30 hoodies, flat pit-to-pit check on 5 random pulls.",
  },
  {
    id: "clip-lot-412",
    lotCode: "LOT #26-0412",
    title: "25 kg Sun-Faded Zip Hoodies Style Bale",
    weightKg: 25.1,
    pieceCount: 43,
    duration: "02:48",
    recordedDate: "Dec 2026",
    destination: "Berlin, DE · Sea-Truck DDP (26d)",
    posterImage: "/images/inspection-video-still.jpg",
    baleSlug: "washed-zip-hoodies-style-25kg",
    notes: "Full rack review prior to compression: every metal zipper cycled on camera before strapping.",
  },
  {
    id: "clip-lot-415",
    lotCode: "LOT #26-0415",
    title: "20 kg Double-Knee & Carpenter Trousers",
    weightKg: 20.4,
    pieceCount: 26,
    duration: "02:31",
    recordedDate: "Dec 2026",
    destination: "Manchester, UK · Air DDP (10d)",
    posterImage: "/images/trousers-workwear-bale.jpg",
    baleSlug: "double-knee-work-trousers-20kg",
    notes: "Waist tape measurements shown in inches (W30–W38) with close-ups of canvas fade and knee panels.",
  },
  {
    id: "clip-lot-419",
    lotCode: "LOT #26-0419",
    title: "25 kg 90s Wide-Leg Indigo Denim",
    weightKg: 25.3,
    pieceCount: 36,
    duration: "02:56",
    recordedDate: "Dec 2026",
    destination: "Amsterdam, NL · Sea-Truck DDP (24d)",
    posterImage: "/images/denim-corduroy-stack.jpg",
    baleSlug: "90s-wide-leg-denim-25kg",
    notes: "Leg opening width verified >= 21 cm flat; wash distribution from stonewash to dark indigo.",
  },
  {
    id: "clip-lot-422",
    lotCode: "LOT #26-0422",
    title: "45 kg Collegiate Fleece & Denim Export",
    weightKg: 45.4,
    pieceCount: 78,
    duration: "03:18",
    recordedDate: "Dec 2026",
    destination: "Austin, TX · Sea-Truck DDP (28d)",
    posterImage: "/images/hoodies-collegiate-stack.jpg",
    baleSlug: "collegiate-athletic-hoodies-45kg",
    notes: "Pre-compression floor count and woven export sack sealing with lot manifest tag attached.",
  },
];

export function getBaleBySlug(slug: string): BaleProduct | undefined {
  return INITIAL_BALE_CATALOG.find((item) => item.slug === slug);
}
