import { i18n } from "@lingui/core";
import type { Messages } from "@lingui/core";
import type { Locale } from "./locales";
import { messages as enMessages } from "./locales/en/messages.ts";
import { messages as ptBrMessages } from "./locales/pt-BR/messages.ts";

const catalogs: Record<Locale, Messages> = {
  en: enMessages,
  "pt-BR": ptBrMessages,
};

i18n.load(catalogs);
i18n.activate("en");

export { i18n };

export function activateLocale(locale: Locale): void {
  i18n.activate(locale);
}
