import { useCallback } from "react";
import strings, { type Locale } from "./strings";

/**
 * Translation hook. Returns a `t(key)` function that resolves
 * localized strings based on the current locale.
 *
 * Usage:
 *   const t = useTranslation("ja");
 *   t("app.title") // "Mogi"
 */
export function useTranslation(locale: Locale = "en") {
  const t = useCallback(
    (key: string): string => {
      return strings[locale]?.[key] ?? strings.en[key] ?? key;
    },
    [locale]
  );

  return t;
}
