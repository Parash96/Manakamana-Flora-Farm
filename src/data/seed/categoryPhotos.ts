import type { Category } from "../types.ts";

/**
 * One large photo per category for the home page carousel (stand-ins from Wikimedia Commons until
 * the owner supplies their own; see IMAGES-TO-REPLACE.md). scripts/images.mjs fetches each pinned
 * file and writes public/img/categories/<category>-{480,960,1600,2400}.webp plus a credit record
 * in src/data/seed/categoryImages.json, which /credits lists.
 */
export interface CategoryPhoto {
  /** Commons file title, pinned so the photo never changes under a rebuild. */
  imageFile: string;
  /** CSS object-position, so the subject stays in frame in the landscape and portrait crops. */
  focus: string;
}

export const CATEGORY_PHOTOS: Record<Category, CategoryPhoto> = {
  perennials: {
    imageFile: "File:Rosa hybrida salmon-orange in Jardin universitaire Roger-Van den Hende, Quebec, Canada.jpg",
    focus: "45% 40%",
  },
  seasonal: { imageFile: "File:Tagetes erecta, Burdwan, West Bengal, India 30 01 2013.jpg", focus: "50% 50%" },
  indoor: { imageFile: "File:Monstera deliciosa kz04.jpg", focus: "50% 45%" },
  fruit: { imageFile: "File:Pomegranate fruit and flower (Punica granatum) – Mediterranean Symbol in Shkodër.jpg", focus: "50% 50%" },
  supplies: { imageFile: "File:Flowerpots 20170807.jpg", focus: "55% 60%" },
};

/** Served URL of a category photo (the 1600 px variant; the image loader picks the right width). */
export function categoryPhotoUrl(category: Category): string {
  return `/img/categories/${category}-1600.webp`;
}
