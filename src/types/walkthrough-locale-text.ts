import { z } from "zod";

/** Text of a walkthrough per locale: one shape for its lines, its names on screen and its style's brand. */
export const localeCode = z.string().regex(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$/, "a locale code such as en or pt-BR");

/** Text per locale ({ en: "…", ru: "…" }), or one string used for every locale. */
export const localeTextSchema = z.union([z.string().min(1), z.record(localeCode, z.string().min(1))]);
export type LocaleText = z.infer<typeof localeTextSchema>;

/** The text for one locale: a plain string serves every locale; a missing locale is undefined. */
export const textFor = (text: LocaleText | undefined, locale: string): string | undefined =>
  text === undefined ? undefined : typeof text === "string" ? text : text[locale];
