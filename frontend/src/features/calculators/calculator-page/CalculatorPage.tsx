import { useState, type FormEvent, type ReactNode } from "react";
import { Trans } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import {
  addCivilDays,
  calculateDailyBudget,
  calculateFinancialRunway,
  calculatePaymentDelay,
  calculatePurchaseImpact,
  civilDateAt,
  SUPPORTED_CURRENCIES,
  type CurrencyCode,
} from "@spendwise/domain";
import { civilDateSchema } from "@spendwise/contracts";
import { ArrowLeft } from "lucide-react";
import { Button } from "../../../components/ui/button";
import { FormField } from "../../../components/ui/form-field";
import { Input } from "../../../components/ui/input";
import { Select } from "../../../components/ui/select";
import { formatMoney, parseAmountToMinorUnits } from "../../../lib/money";
import { calculatorTools, type CalculatorToolId } from "../data/calculator-tools";

type Props = { toolId: CalculatorToolId };
type Result = { title: ReactNode; details: ReactNode };

function localToday(): string {
  return civilDateAt(new Date(), Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC");
}

export function CalculatorPage({ toolId }: Props) {
  const [currency, setCurrency] = useState<CurrencyCode>("BRL");
  const [balanceInput, setBalanceInput] = useState("1000");
  const [reserveInput, setReserveInput] = useState("100");
  const [billsInput, setBillsInput] = useState("300");
  const [purchaseInput, setPurchaseInput] = useState("150");
  const [monthlyCostInput, setMonthlyCostInput] = useState("1200");
  const [incomeInput, setIncomeInput] = useState("2000");
  const [targetDate, setTargetDate] = useState(addCivilDays(localToday(), 14));
  const [delayDays, setDelayDays] = useState("7");
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState(false);
  const { icon: Icon, title, description } = calculatorTools[toolId];
  const locale = document.documentElement.lang || "en";
  const today = localToday();

  function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(false);
    try {
      const currentBalanceMinor = parseAmountToMinorUnits(balanceInput, true);
      const reserveMinor = parseAmountToMinorUnits(reserveInput);
      const billsMinor = parseAmountToMinorUnits(billsInput);
      const target = civilDateSchema.parse(targetDate);
      const expenses =
        billsMinor === 0
          ? []
          : [{ amountMinor: billsMinor, dueDate: target, status: "PENDING" as const }];
      const common = {
        currency,
        currentBalanceMinor,
        reserveMinor,
        today,
        targetDate: target,
        expenses,
      };

      switch (toolId) {
        case "daily-budget": {
          const budget = calculateDailyBudget(common);
          setResult({
            title: <Trans>Estimated available per day</Trans>,
            details:
              budget.dailyBudgetMinor === null ? (
                <Trans>Choose a future date to calculate a daily amount.</Trans>
              ) : (
                <p className="text-4xl font-extrabold text-emerald-800">
                  {formatMoney(budget.dailyBudgetMinor, currency, locale)}
                </p>
              ),
          });
          break;
        }
        case "affordability": {
          const impact = calculatePurchaseImpact({
            ...common,
            purchaseAmountMinor: parseAmountToMinorUnits(purchaseInput),
          });
          setResult({
            title: <Trans>After this purchase</Trans>,
            details: (
              <div className="space-y-2">
                <p className="text-3xl font-extrabold text-emerald-800">
                  {impact.after.dailyBudgetMinor === null ? (
                    <Trans>No eligible days in this plan</Trans>
                  ) : (
                    formatMoney(impact.after.dailyBudgetMinor, currency, locale)
                  )}
                </p>
                <p className="text-sm text-slate-600">
                  {impact.createsDeficit ? (
                    <Trans>This purchase creates a shortfall against bills and reserve.</Trans>
                  ) : (
                    <Trans>
                      Daily estimate changes by{" "}
                      {formatMoney(impact.dailyBudgetChangeMinor ?? 0, currency, locale)}.
                    </Trans>
                  )}
                </p>
              </div>
            ),
          });
          break;
        }
        case "runway": {
          const availableFundsMinor = Math.max(currentBalanceMinor - reserveMinor, 0);
          const runway = calculateFinancialRunway({
            currency,
            availableFundsMinor,
            monthlyEssentialExpensesMinor: parseAmountToMinorUnits(monthlyCostInput),
          });
          setResult({
            title: <Trans>Estimated financial runway</Trans>,
            details:
              runway.estimatedDays === null ? (
                <Trans>Add monthly essential expenses to estimate your runway.</Trans>
              ) : (
                <p className="text-4xl font-extrabold text-emerald-800">
                  <Trans>{runway.estimatedDays} days</Trans>
                </p>
              ),
          });
          break;
        }
        case "payment-delay": {
          const delay = calculatePaymentDelay({
            currency,
            currentBalanceMinor,
            reserveMinor,
            today,
            expectedIncomeDate: target,
            expectedIncomeAmountMinor: parseAmountToMinorUnits(incomeInput),
            delayDays: Number(delayDays),
            expenses,
          });
          setResult({
            title: <Trans>Impact of the delayed payment</Trans>,
            details: (
              <div className="space-y-2">
                <p className="text-3xl font-extrabold text-emerald-800">
                  {delay.delayedBudget.dailyBudgetMinor === null ? (
                    <Trans>No eligible days in this plan</Trans>
                  ) : (
                    formatMoney(delay.delayedBudget.dailyBudgetMinor, currency, locale)
                  )}
                </p>
                <p className="text-sm text-slate-600">
                  {delay.firstShortfallDate ? (
                    <Trans>A shortfall may begin on {delay.firstShortfallDate}.</Trans>
                  ) : (
                    <Trans>No shortfall is projected before the delayed income date.</Trans>
                  )}
                </p>
              </div>
            ),
          });
          break;
        }
        default: {
          const unsupportedTool: never = toolId;
          throw new Error(`Unsupported calculator tool: ${unsupportedTool}`);
        }
      }
    } catch (calculationError) {
      if (!(calculationError instanceof RangeError)) throw calculationError;
      setResult(null);
      setError(true);
    }
  }

  return (
    <main className="min-h-screen bg-[#f7f8f5] px-5 py-10 sm:px-8 sm:py-14">
      <div className="mx-auto max-w-3xl">
        <Link
          to="/tools"
          className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-800"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          <Trans>All tools</Trans>
        </Link>
        <header className="mt-8">
          <span className="grid size-12 place-items-center rounded-2xl bg-emerald-100 text-emerald-800">
            <Icon aria-hidden="true" className="size-6" />
          </span>
          <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-emerald-950 sm:text-4xl">
            {title}
          </h1>
          <p className="mt-2 text-slate-600">{description}</p>
        </header>

        <form
          onSubmit={calculate}
          className="mt-8 grid gap-5 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:grid-cols-2 sm:p-8"
        >
          <FormField label={<Trans>Currency</Trans>} htmlFor="currency">
            <Select
              id="currency"
              value={currency}
              onChange={(event) => {
                const selected = SUPPORTED_CURRENCIES.find(
                  (code) => code === event.currentTarget.value,
                );
                if (!selected) throw new RangeError("Unsupported currency selection.");
                setCurrency(selected);
              }}
            >
              {SUPPORTED_CURRENCIES.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label={<Trans>Current balance</Trans>} htmlFor="balance">
            <Input
              id="balance"
              type="number"
              step="0.01"
              value={balanceInput}
              onChange={(event) => setBalanceInput(event.currentTarget.value)}
              required
            />
          </FormField>
          <FormField label={<Trans>Reserve</Trans>} htmlFor="reserve">
            <Input
              id="reserve"
              type="number"
              min="0"
              step="0.01"
              value={reserveInput}
              onChange={(event) => setReserveInput(event.currentTarget.value)}
              required
            />
          </FormField>
          {toolId !== "runway" && (
            <FormField label={<Trans>Next income date</Trans>} htmlFor="target-date">
              <Input
                id="target-date"
                type="date"
                min={today}
                value={targetDate}
                onChange={(event) => setTargetDate(event.currentTarget.value)}
                required
              />
            </FormField>
          )}
          {toolId !== "runway" && (
            <FormField label={<Trans>Bills due by that date</Trans>} htmlFor="bills">
              <Input
                id="bills"
                type="number"
                min="0"
                step="0.01"
                value={billsInput}
                onChange={(event) => setBillsInput(event.currentTarget.value)}
                required
              />
            </FormField>
          )}
          {toolId === "affordability" && (
            <FormField label={<Trans>Planned purchase</Trans>} htmlFor="purchase">
              <Input
                id="purchase"
                type="number"
                min="0.01"
                step="0.01"
                value={purchaseInput}
                onChange={(event) => setPurchaseInput(event.currentTarget.value)}
                required
              />
            </FormField>
          )}
          {toolId === "runway" && (
            <FormField label={<Trans>Monthly essential expenses</Trans>} htmlFor="monthly-cost">
              <Input
                id="monthly-cost"
                type="number"
                min="0"
                step="0.01"
                value={monthlyCostInput}
                onChange={(event) => setMonthlyCostInput(event.currentTarget.value)}
                required
              />
            </FormField>
          )}
          {toolId === "payment-delay" && (
            <>
              <FormField label={<Trans>Expected income amount</Trans>} htmlFor="income-amount">
                <Input
                  id="income-amount"
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={incomeInput}
                  onChange={(event) => setIncomeInput(event.currentTarget.value)}
                  required
                />
              </FormField>
              <FormField label={<Trans>Delay in days</Trans>} htmlFor="delay-days">
                <Input
                  id="delay-days"
                  type="number"
                  min="0"
                  step="1"
                  value={delayDays}
                  onChange={(event) => setDelayDays(event.currentTarget.value)}
                  required
                />
              </FormField>
            </>
          )}
          <p className="text-sm leading-6 text-slate-600 sm:col-span-2">
            <Trans>
              This estimate uses only the assumptions entered here. It does not include bank data or
              guarantee future income.
            </Trans>
          </p>
          {error && (
            <p role="alert" className="text-sm font-semibold text-red-700 sm:col-span-2">
              <Trans>Check the values and try again.</Trans>
            </p>
          )}
          <Button type="submit" className="sm:col-span-2">
            <Trans>Calculate</Trans>
          </Button>
          {result && (
            <section aria-live="polite" className="rounded-2xl bg-emerald-50 p-5 sm:col-span-2">
              <h2 className="font-bold text-emerald-950">{result.title}</h2>
              <div className="mt-2 text-slate-800">{result.details}</div>
            </section>
          )}
        </form>
      </div>
    </main>
  );
}
