import {
  accountExportSchema,
  accountImportSchema,
  type AccountExport,
  type AccountImport,
} from "@spendwise/contracts";
import { Trans } from "@lingui/react/macro";
import { useRef, useState } from "react";
import { Button } from "../../../../components/ui/button";
import { Label } from "../../../../components/ui/label";
import { importAccount } from "../../../accounts/api";
import { downloadAccountExportFile } from "../../../accounts/download-account-export";

export function AccountDataControls() {
  const fileInput = useRef<HTMLInputElement>(null);
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importData, setImportData] = useState<AccountImport | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [message, setMessage] = useState<
    { kind: "exported" } | { kind: "imported"; transactions: number; recurrences: number } | null
  >(null);
  const [error, setError] = useState("");

  async function downloadExport() {
    setExporting(true);
    setError("");
    setMessage(null);
    try {
      await downloadAccountExportFile();
      setMessage({ kind: "exported" });
    } catch (exportError) {
      if (!(exportError instanceof Error)) throw exportError;
      setError(exportError.message);
    } finally {
      setExporting(false);
    }
  }

  async function readImport(file: File | undefined) {
    setImportData(null);
    setConfirmed(false);
    setMessage(null);
    setError("");
    if (!file) return;
    try {
      const content: unknown = JSON.parse(await file.text());
      const parsed = accountExportSchema.parse(content);
      setImportData(toImportData(parsed));
    } catch (importError) {
      if (!(importError instanceof Error)) throw importError;
      setError(importError.message);
    }
  }

  async function applyImport() {
    if (!importData || !confirmed) return;
    setImporting(true);
    setError("");
    setMessage(null);
    try {
      const result = await importAccount(importData);
      setMessage({
        kind: "imported",
        transactions: result.importedTransactions,
        recurrences: result.importedRecurrences ?? 0,
      });
      setImportData(null);
      setConfirmed(false);
      if (fileInput.current) fileInput.current.value = "";
    } catch (importError) {
      if (!(importError instanceof Error)) throw importError;
      setError(importError.message);
    } finally {
      setImporting(false);
    }
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="text-lg font-bold text-emerald-950">
        <Trans>Export or restore account data</Trans>
      </h2>
      <p className="mt-2 text-sm leading-6 text-slate-600">
        <Trans>
          Exports include wallet, movements, recurrence rules, and adjustment history. Keep the
          downloaded file private.
        </Trans>
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        <Button
          type="button"
          variant="outline"
          disabled={exporting}
          onClick={() => void downloadExport()}
        >
          <Trans>Download account export</Trans>
        </Button>
        <Button type="button" variant="outline" onClick={() => fileInput.current?.click()}>
          <Trans>Choose import file</Trans>
        </Button>
        <Label htmlFor="account-import-file" className="sr-only">
          <Trans>Choose account export file</Trans>
        </Label>
        <input
          ref={fileInput}
          id="account-import-file"
          type="file"
          accept="application/json,.json"
          className="sr-only"
          onChange={(event) => void readImport(event.currentTarget.files?.[0])}
        />
      </div>
      {importData && (
        <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-4">
          <p className="text-sm text-amber-950">
            <Trans>
              Import is only available for an empty account. It does not merge with or replace
              existing account data. Review the selected file before continuing.
            </Trans>
          </p>
          <label className="mt-3 flex items-start gap-3 text-sm text-amber-950">
            <input
              type="checkbox"
              className="mt-1 size-4 accent-emerald-800"
              checked={confirmed}
              onChange={(event) => setConfirmed(event.currentTarget.checked)}
            />
            <span>
              <Trans>I confirm I am restoring this file into an empty account.</Trans>
            </span>
          </label>
          <Button
            type="button"
            className="mt-4"
            disabled={!confirmed || importing}
            onClick={() => void applyImport()}
          >
            <Trans>Restore from this file</Trans>
          </Button>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-800">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="mt-3 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">
          {message.kind === "exported" ? (
            <Trans>Export downloaded.</Trans>
          ) : (
            <Trans>
              Import complete. {message.transactions} movements and {message.recurrences} recurring
              items restored.
            </Trans>
          )}
        </p>
      )}
    </section>
  );
}

function toImportData(data: AccountExport): AccountImport {
  if (data.formatVersion === 1) {
    return accountImportSchema.parse({
      formatVersion: 1,
      wallet: data.wallet,
      transactions: data.transactions,
      confirmImport: true,
    });
  }
  return accountImportSchema.parse({
    formatVersion: 2,
    wallet: data.wallet,
    transactions: data.transactions,
    recurrences: data.recurrences,
    adjustments: data.adjustments,
    confirmImport: true,
  });
}
