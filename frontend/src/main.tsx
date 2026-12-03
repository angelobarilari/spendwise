import React from "react";
import ReactDOM from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nProvider } from "@lingui/react";
import { RouterProvider } from "@tanstack/react-router";
import { AuthSessionProvider } from "./features/auth/auth-session";
import { i18n } from "./features/localization/i18n";
import { router } from "./router";
import "./styles.css";

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } },
});
const root = document.getElementById("root");

if (!root) throw new Error("Missing root element.");
document.documentElement.lang = i18n.locale;

ReactDOM.createRoot(root).render(
  <React.StrictMode>
    <I18nProvider i18n={i18n}>
      <QueryClientProvider client={queryClient}>
        <AuthSessionProvider queryClient={queryClient}>
          <RouterProvider router={router} />
        </AuthSessionProvider>
      </QueryClientProvider>
    </I18nProvider>
  </React.StrictMode>,
);
