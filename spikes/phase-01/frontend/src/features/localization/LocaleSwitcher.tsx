import { Trans } from "@lingui/react/macro";
import { activateLocale } from "../../i18n";
import type { Locale } from "../../locales";
import { Label } from "../../components/ui/label";
import { Select } from "../../components/ui/select";

export function LocaleSwitcher() {
  return (
    <Label className="inline-flex max-w-full items-center gap-2">
      <Trans>Language</Trans>
      <Select
        aria-label="Language"
        className="w-auto"
        defaultValue="en"
        onChange={(event) => activateLocale(event.currentTarget.value as Locale)}
      >
        <option value="en">English</option>
        <option value="pt-BR">Português (Brasil)</option>
      </Select>
    </Label>
  );
}
