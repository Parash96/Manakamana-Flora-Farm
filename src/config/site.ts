export const siteFallback = {
  name: "Manakamana Flora Farm",
  location: "Hattigauda, Kathmandu, Nepal",
  phone: "",
  whatsapp: "",
  email: "",
  facebook: "",
  instagram: "",
  tiktok: "",
  mapUrl: "",
  hours: "",
} as const;

export type SiteSettings = { [K in keyof typeof siteFallback]: string };
