export const siteFallback = {
  name: "Plant House Manakamana Nursery",
  location: "Chauthe, Pokhara, Nepal",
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

/** Google Maps text query for the nursery: it stands right beside Pokhara Public School in Chauthe. */
export const MAP_QUERY_FALLBACK = "Pokhara Public School, Chauthe, Pokhara";

/** Pokhara Public School (OpenStreetMap way 417517003); the nursery is right beside it. */
export const NURSERY_GEO = { latitude: 28.1928, longitude: 84.019 } as const;
