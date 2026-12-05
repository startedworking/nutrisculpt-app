export const BRAND = "NutriSculpt";

// Confirmed public social destinations. Environment-variable overrides
// (NEXT_PUBLIC_INSTA / NEXT_PUBLIC_YOUTUBE) take precedence when set.
export const LINKS = {
  youtube: process.env.NEXT_PUBLIC_YOUTUBE || "https://www.youtube.com/@nutrisculpt_official",
  whatsapp: process.env.NEXT_PUBLIC_WHATSAPP,
  instagram: process.env.NEXT_PUBLIC_INSTA || "https://www.instagram.com/nutrisculpt_official/",
};