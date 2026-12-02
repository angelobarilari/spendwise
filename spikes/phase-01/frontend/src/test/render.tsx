import { I18nProvider } from "@lingui/react";
import { render, type RenderOptions } from "@testing-library/react";
import type { ReactElement } from "react";
import { i18n } from "../i18n";

export function renderWithI18n(ui: ReactElement, options?: RenderOptions) {
  i18n.activate("en");
  return render(<I18nProvider i18n={i18n}>{ui}</I18nProvider>, options);
}
