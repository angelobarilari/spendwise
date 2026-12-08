import { zodResolver } from "@hookform/resolvers/zod";
import { Trans } from "@lingui/react/macro";
import { useNavigate } from "@tanstack/react-router";
import type { User } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import type { ReactNode } from "react";
import { Button } from "../../../../components/ui/button";
import {
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogRoot,
  DialogTitle,
  DialogTrigger,
} from "../../../../components/ui/dialog";
import { Checkbox } from "../../../../components/ui/checkbox";
import { Input } from "../../../../components/ui/input";
import { Label } from "../../../../components/ui/label";
import { startAccountDeletion } from "../../../accounts/api";
import { downloadAccountExportFile } from "../../../accounts/download-account-export";
import {
  createAccountDeletionFormSchema,
  type AccountDeletionFormValues,
} from "../../../accounts/schemas/account-deletion-form-schema";
import {
  reauthenticateUser,
  usesEmailAuth,
  type ReauthenticationResult,
} from "../../../auth/auth-service";
import { getSupabaseClient } from "../../../auth/supabase";

export function AccountDeletionDialog({ user }: { user: User }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reauthenticationPending, setReauthenticationPending] = useState(false);
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<ReactNode>(null);
  const [exportDownloaded, setExportDownloaded] = useState(false);
  const requiresPassword = usesEmailAuth(user);
  const form = useForm<AccountDeletionFormValues>({
    resolver: zodResolver(createAccountDeletionFormSchema(requiresPassword)),
    mode: "onChange",
    defaultValues: { currentPassword: "", confirmation: "", confirmed: false },
  });
  const { reset } = form;

  async function downloadBeforeDeletion() {
    setExporting(true);
    setExportError(null);
    setExportDownloaded(false);
    try {
      await downloadAccountExportFile();
      setExportDownloaded(true);
    } catch (downloadError) {
      setExportError(
        downloadError instanceof Error ? (
          downloadError.message
        ) : (
          <Trans>Account export could not be downloaded. Please try again.</Trans>
        ),
      );
    } finally {
      setExporting(false);
    }
  }

  useEffect(() => {
    if (open) reset({ currentPassword: "", confirmation: "", confirmed: false });
  }, [open, reset]);

  useEffect(() => {
    if (window.sessionStorage.getItem("spendwise.deletion-reauth-pending") === "true") {
      window.sessionStorage.removeItem("spendwise.deletion-reauth-pending");
      setReauthenticationPending(true);
    }
  }, []);

  const submitDeletion = form.handleSubmit(async (values) => {
    setBusy(true);
    setError("");
    try {
      const reauthentication: ReauthenticationResult = await reauthenticateUser(
        user,
        requiresPassword ? values.currentPassword : undefined,
      );
      if (reauthentication === "redirecting") {
        setReauthenticationPending(true);
        setBusy(false);
        return;
      }
      window.sessionStorage.setItem("spendwise.account-deletion-started", "true");
      await startAccountDeletion({ confirmation: "DELETE" });
    } catch (deletionError) {
      window.sessionStorage.removeItem("spendwise.account-deletion-started");
      setBusy(false);
      if (!(deletionError instanceof Error)) throw deletionError;
      setError(deletionError.message);
      return;
    }

    try {
      const { error: signOutError } = await getSupabaseClient().auth.signOut();
      if (signOutError) throw signOutError;
      await navigate({ to: "/" });
    } catch (signOutError) {
      setBusy(false);
      if (!(signOutError instanceof Error)) throw signOutError;
      setError(`Deletion has started, but sign-out failed: ${signOutError.message}`);
    }
  });

  return (
    <DialogRoot
      open={open}
      onOpenChange={(nextOpen) => {
        if (busy && !nextOpen) return;
        setOpen(nextOpen);
        if (!nextOpen) {
          reset({ currentPassword: "", confirmation: "", confirmed: false });
          setError("");
          setExportError(null);
          setExportDownloaded(false);
        }
      }}
    >
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          className="border-red-300 text-red-800 hover:bg-red-50"
        >
          <Trans>Delete account</Trans>
        </Button>
      </DialogTrigger>
      {reauthenticationPending && (
        <p role="status" className="mt-3 text-sm text-emerald-800">
          <Trans>Sign in again with Google, then reopen this dialog and confirm deletion.</Trans>
        </p>
      )}
      <DialogContent onEscapeKeyDown={(event) => busy && event.preventDefault()}>
        <DialogTitle className="text-xl font-bold text-red-900">
          <Trans>Permanently delete your account?</Trans>
        </DialogTitle>
        <DialogDescription className="mt-3 text-sm leading-6 text-slate-700">
          <Trans>
            This blocks access immediately and schedules your account data for deletion. This action
            cannot be undone. Download an export first if you need a copy.
          </Trans>
        </DialogDescription>
        <div className="mt-4">
          <Button
            type="button"
            variant="outline"
            disabled={exporting || busy}
            onClick={() => void downloadBeforeDeletion()}
          >
            <Trans>Download account export before deletion</Trans>
          </Button>
          {exportDownloaded && (
            <p role="status" className="mt-2 text-sm text-emerald-800">
              <Trans>Account export downloaded.</Trans>
            </p>
          )}
          {exportError && (
            <p role="alert" className="mt-2 text-sm text-red-700">
              {exportError}
            </p>
          )}
        </div>
        {requiresPassword && (
          <div className="mt-5 space-y-2">
            <Label htmlFor="delete-current-password">
              <Trans>Current password</Trans>
            </Label>
            <Input
              id="delete-current-password"
              type="password"
              autoComplete="current-password"
              {...form.register("currentPassword")}
            />
          </div>
        )}
        <div className="mt-5 space-y-2">
          <Label htmlFor="delete-confirmation">
            <Trans>Type DELETE to confirm</Trans>
          </Label>
          <Input id="delete-confirmation" autoComplete="off" {...form.register("confirmation")} />
        </div>
        <label
          htmlFor="delete-account-confirmation"
          className="mt-4 flex items-start gap-3 text-sm leading-6 text-slate-700"
        >
          <Checkbox
            id="delete-account-confirmation"
            className="mt-1 accent-red-700"
            {...form.register("confirmed")}
          />
          <span>
            <Trans>I understand this permanently deletes my account data.</Trans>
          </span>
        </label>
        {error && (
          <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-800">
            {error}
          </p>
        )}
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <DialogClose asChild>
            <Button type="button" variant="outline" disabled={busy}>
              <Trans>Cancel</Trans>
            </Button>
          </DialogClose>
          <Button
            type="button"
            className="bg-red-700 hover:bg-red-800"
            disabled={busy || !form.formState.isValid}
            onClick={() => void submitDeletion()}
          >
            <Trans>Confirm permanent deletion</Trans>
          </Button>
        </div>
      </DialogContent>
    </DialogRoot>
  );
}
