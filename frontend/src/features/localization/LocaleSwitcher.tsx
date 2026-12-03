import { Trans } from "@lingui/react/macro";
import { Label } from "../../components/ui/label";
import { Select } from "../../components/ui/select";
import { i18n } from "./i18n";

export function LocaleSwitcher() {
  return (
    <div className="flex items-center gap-2">
      <Label htmlFor="locale" className="sr-only">
        <Trans>Language</Trans>
      </Label>
      <Select
        id="locale"
        value={i18n.locale}
        onChange={(event) => {
          const locale = event.currentTarget.value;
          if (locale !== "en" && locale !== "pt-BR") {
            throw new Error(`Unsupported locale: ${locale}`);
          }
          localStorage.setItem("spendwise.locale", locale);
          i18n.activate(locale);
          document.documentElement.lang = locale;
        }}
        className="border-0 bg-transparent py-2 text-sm font-medium text-emerald-950"
      >
        <option value="en">English</option>
        <option value="pt-BR">Português</option>
      </Select>
    </div>
  );
}
