import { Trans } from "@lingui/react/macro";

export function FieldError({ message }: { message: string | undefined }) {
  const isTechnicalValidationMessage =
    message !== undefined &&
    (/^(Too small:|Too big:|Invalid input:|Invalid string:|Invalid number:|Invalid date:|Invalid enum value|Invalid email address|Invalid format:)/i.test(
      message,
    ) ||
      /^\s*\[\s*\{[\s\S]*"code"\s*:/.test(message));
  const isFutureOccurrenceMessage = message === "Choose a future date for the next occurrence.";

  return message ? (
    <p role="alert" className="text-sm text-red-700">
      {isFutureOccurrenceMessage ? (
        <Trans>Choose a future date for the next occurrence.</Trans>
      ) : isTechnicalValidationMessage ? (
        <Trans>Check the values and try again.</Trans>
      ) : (
        message
      )}
    </p>
  ) : null;
}
