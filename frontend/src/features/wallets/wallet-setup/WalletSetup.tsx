import { zodResolver } from "@hookform/resolvers/zod";
import { Trans } from "@lingui/react/macro";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { SUPPORTED_CURRENCIES } from "@spendwise/domain";
import { Button } from "../../../components/ui/button";
import { Input } from "../../../components/ui/input";
import { Label } from "../../../components/ui/label";
import { Select } from "../../../components/ui/select";
import { parseAmountToMinorUnits } from "../../../lib/money";
import { useCreateWalletMutation } from "../api";

const walletSetupSchema = z.object({
  name: z.string().trim().min(1).max(80),
  openingBalance: z.string().regex(/^\d+(?:\.\d{0,2})?$/),
  currency: z.enum(SUPPORTED_CURRENCIES),
  timeZone: z.string().trim().min(1),
});

type WalletSetupValues = z.infer<typeof walletSetupSchema>;

export function WalletSetup({ uid }: { uid: string }) {
  const createWallet = useCreateWalletMutation(uid);
  const form = useForm<WalletSetupValues>({
    resolver: zodResolver(walletSetupSchema),
    defaultValues: {
      name: "",
      openingBalance: "0",
      currency: "BRL",
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
    },
  });

  const submit = form.handleSubmit(async (values) => {
    form.clearErrors("root.server");
    try {
      await createWallet.mutateAsync({
        idempotencyKey: crypto.randomUUID(),
        name: values.name,
        openingBalanceMinor: parseAmountToMinorUnits(values.openingBalance),
        currency: values.currency,
        snapshotAtUtc: new Date().toISOString(),
        timeZone: values.timeZone,
      });
    } catch (error) {
      if (!(error instanceof Error)) throw error;
      form.setError("root.server", { message: error.message });
    }
  });

  return (
    <main className="mx-auto max-w-xl px-5 py-10 sm:px-8 sm:py-16">
      <p className="text-sm font-bold uppercase tracking-wide text-emerald-800">
        <Trans>One-time setup</Trans>
      </p>
      <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-emerald-950">
        <Trans>Start with your current balance</Trans>
      </h1>
      <p className="mt-3 leading-7 text-slate-600">
        <Trans>
          This is the opening snapshot for your wallet. Transactions dated before this local date
          cannot be counted as new cash movements.
        </Trans>
      </p>

      <form onSubmit={submit} className="mt-8 space-y-5 rounded-3xl bg-white p-6 shadow-sm sm:p-8">
        <div className="space-y-2">
          <Label htmlFor="wallet-name">
            <Trans>Wallet name</Trans>
          </Label>
          <Input id="wallet-name" autoComplete="off" {...form.register("name")} />
          {form.formState.errors.name && (
            <FieldError message={form.formState.errors.name.message} />
          )}
        </div>
        <div className="space-y-2">
          <Label htmlFor="opening-balance">
            <Trans>Opening balance</Trans>
          </Label>
          <Input
            id="opening-balance"
            type="number"
            min="0"
            step="0.01"
            inputMode="decimal"
            {...form.register("openingBalance")}
          />
          {form.formState.errors.openingBalance && (
            <FieldError message={form.formState.errors.openingBalance.message} />
          )}
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="wallet-currency">
              <Trans>Currency</Trans>
            </Label>
            <Select id="wallet-currency" {...form.register("currency")}>
              {SUPPORTED_CURRENCIES.map((currency) => (
                <option key={currency} value={currency}>
                  {currency}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="wallet-time-zone">
              <Trans>Account time zone</Trans>
            </Label>
            <Input id="wallet-time-zone" {...form.register("timeZone")} />
            {form.formState.errors.timeZone && (
              <FieldError message={form.formState.errors.timeZone.message} />
            )}
          </div>
        </div>
        {form.formState.errors.root?.server && (
          <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">
            {form.formState.errors.root.server.message}
          </p>
        )}
        <p className="text-sm leading-6 text-slate-600">
          <Trans>
            The snapshot is saved with the current time and your selected time zone. You can change
            the time zone later without changing stored transaction dates.
          </Trans>
        </p>
        <Button type="submit" className="w-full" disabled={createWallet.isPending}>
          <Trans>Save wallet</Trans>
        </Button>
      </form>
    </main>
  );
}

function FieldError({ message }: { message: string | undefined }) {
  return message ? (
    <p role="alert" className="text-sm text-red-700">
      {message}
    </p>
  ) : null;
}
