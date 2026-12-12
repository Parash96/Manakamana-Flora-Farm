import type { Bilingual } from "../types.ts";

export interface SeedSupply {
  name: string;
  localName: string;
  shortDescription: string;
  description: string;
  options: { key: string; label: Bilingual; price: number }[];
  imageQuery: string;
  imageFile?: string;
  imageAlt: string;
  featured?: boolean;
}

const standard: Bilingual = { en: "Standard", ne: "सामान्य" };

export const SUPPLIES: SeedSupply[] = [
  {
    name: "Plastic Pots", localName: "प्लास्टिकको गमला",
    shortDescription: "Lightweight pots with drainage holes.",
    description: "Lightweight plastic pots with drainage holes, suitable for seedlings, flowers and houseplants. Available in three sizes.",
    options: [
      { key: "small", label: { en: "Small", ne: "सानो" }, price: 80 },
      { key: "medium", label: { en: "Medium", ne: "मध्यम" }, price: 150 },
      { key: "large", label: { en: "Large", ne: "ठूलो" }, price: 280 },
    ],
    imageQuery: "plastic flower pots stack", imageFile: "File:Plastic nursery plant pot 2022.jpg", imageAlt: "Brown plastic nursery pot with drainage holes",
  },
  {
    name: "Ceramic Pots", localName: "सिरामिकको गमला",
    shortDescription: "Glazed ceramic pots for a finished look.",
    description: "Glazed ceramic pots that give indoor plants a finished look. Check that the pot has a drainage hole, or use it as an outer cover pot.",
    options: [
      { key: "small", label: { en: "Small", ne: "सानो" }, price: 450 },
      { key: "large", label: { en: "Large", ne: "ठूलो" }, price: 1200 },
    ],
    imageQuery: "ceramic flower pot planter", imageFile: "File:Three-green-assorted-plants-in-white-ceramic-pots-776656.jpg", imageAlt: "Small succulents in white ceramic pots",
  },
  {
    name: "Potting Mix", localName: "गमलाको माटो",
    shortDescription: "Loose, well-drained mix for pots and containers.",
    description: "A loose, well-drained growing mix for pots and containers. It holds moisture while letting excess water drain.",
    options: [
      { key: "5kg", label: { en: "5 kg", ne: "५ केजी" }, price: 250 },
      { key: "10kg", label: { en: "10 kg", ne: "१० केजी" }, price: 450 },
    ],
    imageQuery: "potting soil compost garden hands", imageFile: "File:HandsInSoil.jpg", imageAlt: "Hands holding dark potting soil",
  },
  {
    name: "Organic Compost", localName: "प्राङ्गारिक कम्पोस्ट मल",
    shortDescription: "Decomposed organic matter to enrich garden soil.",
    description: "Compost is decomposed organic matter that improves soil structure and feeds plants slowly. Mix it into beds or potting soil.",
    options: [
      { key: "5kg", label: { en: "5 kg", ne: "५ केजी" }, price: 200 },
      { key: "10kg", label: { en: "10 kg", ne: "१० केजी" }, price: 380 },
    ],
    imageQuery: "compost soil humus garden", imageFile: "File:Compost final.jpg", imageAlt: "Compost heap in a community garden",
  },
  {
    name: "Hand Trowel", localName: "हाते कुटो",
    shortDescription: "Small hand digging tool for planting and potting.",
    description: "A small hand digging tool for planting, transplanting and potting.",
    options: [{ key: "standard", label: standard, price: 250 }],
    imageQuery: "garden hand trowel", imageAlt: "Two garden hand trowels on paving stones",
  },
  {
    name: "Pruning Shears", localName: "छाँटने कैँची",
    shortDescription: "Hand shears for trimming stems and branches.",
    description: "Hand shears for trimming stems, deadheading flowers and light pruning.",
    options: [{ key: "standard", label: standard, price: 550 }],
    imageQuery: "pruning shears secateurs", imageFile: "File:Fiskars P121 Solid Bypass Pruner.jpg", imageAlt: "Black bypass pruning shears on a grey surface",
  },
  {
    name: "Watering Can", localName: "पानी दिने क्यान",
    shortDescription: "Long-spout can with a sprinkler rose.",
    description: "A watering can with a long spout and a removable sprinkler rose, for gentle watering of pots and seedlings.",
    options: [{ key: "standard", label: standard, price: 600 }],
    imageQuery: "watering can garden", imageFile: "File:MetalwateringcansDec08.jpg", imageAlt: "Old metal watering cans with sprinkler roses",
  },
];
