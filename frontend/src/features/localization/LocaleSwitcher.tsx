import { useLingui } from "@lingui/react";
import { Trans } from "@lingui/react/macro";
import { Label } from "../../components/ui/label";
import { Select } from "../../components/ui/select";

export function LocaleSwitcher() {
  const { i18n } = useLingui();

  return (
    <>
      <Label htmlFor="locale" className="sr-only">
        <Trans>Language</Trans>
      </Label>
      <Select
        id="locale"
        containerClassName="w-28 sm:w-32"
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
        className="whitespace-nowrap border-slate-200 bg-white text-xs font-medium text-emerald-950 sm:text-sm"
      >
        <option value="en">English</option>
        <option value="pt-BR">Português</option>
      </Select>
    </>
  );
}
