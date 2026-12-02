import { Trans } from "@lingui/react/macro";
import { activateLocale } from "../i18n";
import type { Locale } from "../locales";

export function LocaleSwitcher() {
  return (
    <label className="locale-switcher">
      <span><Trans>Language</Trans></span>
      <select
        aria-label="Language"
        defaultValue="en"
        onChange={(event) => activateLocale(event.currentTarget.value as Locale)}
      >
        <option value="en">English</option>
        <option value="pt-BR">Português (Brasil)</option>
      </select>
    </label>
  );
}
