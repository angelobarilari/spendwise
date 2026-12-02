import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react";

interface DaysRemainingProps {
  days: number;
}

export function DaysRemaining({ days }: DaysRemainingProps) {
  const { i18n } = useLingui();
  const message = msg({
    id: "days-remaining",
    message: "{days, plural, one {# day remaining} other {# days remaining}}",
  });
  return <p>{i18n._({ ...message, values: { days } })}</p>;
}
