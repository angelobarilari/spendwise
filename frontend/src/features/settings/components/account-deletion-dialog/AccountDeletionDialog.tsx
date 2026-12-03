import { zodResolver } from "@hookform/resolvers/zod";
import { Trans } from "@lingui/react/macro";
import { useNavigate } from "@tanstack/react-router";
import { signOut, type User } from "firebase/auth";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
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
import { Input } from "../../../../components/ui/input";
import { Label } from "../../../../components/ui/label";
import { startAccountDeletion } from "../../../accounts/api";
import { downloadAccountExportFile } from "../../../accounts/download-account-export";
import { getFirebaseAuth } from "../../../auth/firebase";
import { reauthenticateUser } from "../../../auth/auth-service";

function createDeletionFormSchema(requiresPassword: boolean) {
  return z
    .object({
      currentPassword: z.string(),
      confirmation: z.string(),
      confirmed: z.boolean(),
    })
    .superRefine((values, context) => {
      if (requiresPassword && !values.currentPassword) {
        context.addIssue({
          code: "custom",
          message: "Enter your current password.",
          path: ["currentPassword"],
        });
      }
      if (values.confirmation !== "DELETE") {
        context.addIssue({
          code: "custom",
          message: "Type DELETE exactly to confirm.",
          path: ["confirmation"],
        });
      }
      if (!values.confirmed) {
        context.addIssue({
          code: "custom",
          message: "Confirm that you understand this action.",
          path: ["confirmed"],
        });
      }
    });
}

type DeletionFormValues = z.infer<ReturnType<typeof createDeletionFormSchema>>;

export function AccountDeletionDialog({ user }: { user: User }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<ReactNode>(null);
  const [exportDownloaded, setExportDownloaded] = useState(false);
  const requiresPassword = user.providerData.some(({ providerId }) => providerId === "password");
  const form = useForm<DeletionFormValues>({
    resolver: zodResolver(createDeletionFormSchema(requiresPassword)),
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

  const submitDeletion = form.handleSubmit(async (values) => {
    setBusy(true);
    setError("");
    try {
      await reauthenticateUser(user, requiresPassword ? values.currentPassword : undefined);
      await user.getIdToken(true);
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
      await signOut(getFirebaseAuth());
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
        <label className="mt-4 flex items-start gap-3 text-sm leading-6 text-slate-700">
          <input
            type="checkbox"
            className="mt-1 size-4 accent-red-700"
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
