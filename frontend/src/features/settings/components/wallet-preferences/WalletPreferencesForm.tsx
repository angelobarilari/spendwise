import { zodResolver } from "@hookform/resolvers/zod";
import {
  updateReserveSchema,
  updateWalletSchema,
  type Reserve,
  type Wallet,
} from "@spendwise/contracts";
import { Trans } from "@lingui/react/macro";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "../../../../components/ui/button";
import { Input } from "../../../../components/ui/input";
import { Label } from "../../../../components/ui/label";
import { parseAmountToMinorUnits } from "../../../../lib/money";
import { useUpdateReserveMutation, useUpdateWalletMutation } from "../../../wallets/api";

const walletFormSchema = z.object({
  name: z.string().trim().min(1).max(80),
  timeZone: z.string().trim().min(1),
});

const reserveFormSchema = z.object({
  amount: z.string().regex(/^\d+(?:\.\d{0,2})?$/),
  label: z.string().max(80),
});

type WalletValues = z.infer<typeof walletFormSchema>;
type ReserveValues = z.infer<typeof reserveFormSchema>;

export function WalletPreferencesForm({
  uid,
  wallet,
  reserve,
}: {
  uid: string;
  wallet: Wallet;
  reserve: Reserve;
}) {
  const updateWallet = useUpdateWalletMutation(uid);
  const updateReserve = useUpdateReserveMutation(uid);
  const [walletSaved, setWalletSaved] = useState(false);
  const [reserveSaved, setReserveSaved] = useState(false);
  const walletForm = useForm<WalletValues>({
    resolver: zodResolver(walletFormSchema),
    defaultValues: { name: wallet.name, timeZone: wallet.timeZone },
  });
  const reserveForm = useForm<ReserveValues>({
    resolver: zodResolver(reserveFormSchema),
    defaultValues: {
      amount: minorUnitsInput(reserve.amountMinor),
      label: reserve.label ?? "",
    },
  });
  const { reset: resetWallet } = walletForm;
  const { reset: resetReserve } = reserveForm;

  useEffect(() => {
    resetWallet({ name: wallet.name, timeZone: wallet.timeZone });
  }, [resetWallet, wallet]);
  useEffect(() => {
    resetReserve({ amount: minorUnitsInput(reserve.amountMinor), label: reserve.label ?? "" });
  }, [resetReserve, reserve]);

  const saveWallet = walletForm.handleSubmit(async (values) => {
    walletForm.clearErrors("root.server");
    setWalletSaved(false);
    try {
      await updateWallet.mutateAsync(
        updateWalletSchema.parse({
          idempotencyKey: crypto.randomUUID(),
          expectedVersion: wallet.version,
          name: values.name,
          timeZone: values.timeZone,
        }),
      );
      setWalletSaved(true);
    } catch (error) {
      if (!(error instanceof Error)) throw error;
      walletForm.setError("root.server", { message: error.message });
    }
  });

  const saveReserve = reserveForm.handleSubmit(async (values) => {
    reserveForm.clearErrors("root.server");
    setReserveSaved(false);
    try {
      await updateReserve.mutateAsync(
        updateReserveSchema.parse({
          idempotencyKey: crypto.randomUUID(),
          expectedVersion: reserve.version,
          amountMinor: parseAmountToMinorUnits(values.amount),
          ...(values.label.trim() ? { label: values.label.trim() } : {}),
        }),
      );
      setReserveSaved(true);
    } catch (error) {
      if (!(error instanceof Error)) throw error;
      reserveForm.setError("root.server", { message: error.message });
    }
  });

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <form
        onSubmit={saveWallet}
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5"
      >
        <h2 className="text-lg font-bold text-emerald-950">
          <Trans>Wallet details</Trans>
        </h2>
        <div className="space-y-2">
          <Label htmlFor="settings-wallet-name">
            <Trans>Wallet name</Trans>
          </Label>
          <Input id="settings-wallet-name" {...walletForm.register("name")} />
          <FieldError message={walletForm.formState.errors.name?.message} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="settings-time-zone">
            <Trans>Account time zone</Trans>
          </Label>
          <Input id="settings-time-zone" {...walletForm.register("timeZone")} />
          <FieldError message={walletForm.formState.errors.timeZone?.message} />
        </div>
        <p className="text-sm leading-6 text-slate-600">
          <Trans>Changing the time zone does not change any saved civil dates.</Trans>
        </p>
        {walletSaved && (
          <p role="status" className="text-sm font-semibold text-emerald-800">
            <Trans>Wallet settings saved.</Trans>
          </p>
        )}
        {walletForm.formState.errors.root?.server && (
          <p role="alert" className="text-sm text-red-700">
            {walletForm.formState.errors.root.server.message}
          </p>
        )}
        <Button type="submit" disabled={updateWallet.isPending}>
          <Trans>Save wallet</Trans>
        </Button>
      </form>

      <form
        onSubmit={saveReserve}
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5"
      >
        <h2 className="text-lg font-bold text-emerald-950">
          <Trans>Protected reserve</Trans>
        </h2>
        <p className="text-sm leading-6 text-slate-600">
          <Trans>This amount is set aside once when calculating your available daily budget.</Trans>
        </p>
        <div className="space-y-2">
          <Label htmlFor="reserve-amount">
            <Trans>Reserve amount</Trans> ({wallet.currency})
          </Label>
          <Input
            id="reserve-amount"
            type="number"
            min="0"
            step="0.01"
            {...reserveForm.register("amount")}
          />
          <FieldError message={reserveForm.formState.errors.amount?.message} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="reserve-label">
            <Trans>Label (optional)</Trans>
          </Label>
          <Input id="reserve-label" maxLength={80} {...reserveForm.register("label")} />
        </div>
        {reserveSaved && (
          <p role="status" className="text-sm font-semibold text-emerald-800">
            <Trans>Reserve saved.</Trans>
          </p>
        )}
        {reserveForm.formState.errors.root?.server && (
          <p role="alert" className="text-sm text-red-700">
            {reserveForm.formState.errors.root.server.message}
          </p>
        )}
        <Button type="submit" disabled={updateReserve.isPending}>
          <Trans>Save reserve</Trans>
        </Button>
      </form>
    </div>
  );
}

function minorUnitsInput(amount: number): string {
  return `${Math.floor(amount / 100)}.${String(amount % 100).padStart(2, "0")}`;
}

function FieldError({ message }: { message: string | undefined }) {
  return message ? (
    <p role="alert" className="text-sm text-red-700">
      {message}
    </p>
  ) : null;
}
