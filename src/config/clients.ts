export interface ClientPartner {
  id: string;
  category: string;
  status: string;
  name: string;
  description: string;
  quote: string;
}

export const CLIENTS_AND_PARTNERS: ClientPartner[] = [
  {
    id: "narayan-seva-sansthan",
    category: "HEALTHCARE & PROSTHETICS // NGO PARTNER",
    status: "ACTIVE CLIENT",
    name: "Narayan Seva Sansthan",
    description:
      "Custom 3D-printed functional prototypes, assistive components, and precision-fitted hardware parts engineered for real-world reliability.",
    quote:
      "Precision rapid prototyping and dependable turnaround from the SUSI Labs team.",
  },
  {
    id: "viranis-fragrances",
    category: "LUXURY PACKAGING & D2C BRAND",
    status: "ACTIVE CLIENT",
    name: "Virani’s Fragrances",
    description:
      "Custom-designed bottle caps, display stands, and precision multi-color packaging prototypes crafted for brand identity and small-batch production.",
    quote:
      "Clean surface finish and bespoke product details that bring our fragrance line to life.",
  },
];
