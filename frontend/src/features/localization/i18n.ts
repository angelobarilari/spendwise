import { i18n } from "@lingui/core";
import { messages as english } from "../../locales/en/messages.ts";
import { messages as portuguese } from "../../locales/pt-BR/messages.ts";

i18n.load("en", english);
i18n.load("pt-BR", portuguese);

const savedLocale = localStorage.getItem("spendwise.locale");
const preferredLocale = navigator.language.toLowerCase().startsWith("pt") ? "pt-BR" : "en";
i18n.activate(savedLocale === "pt-BR" || savedLocale === "en" ? savedLocale : preferredLocale);

export { i18n };
