import type { Response } from "express";

export type ApiErrorBody = {
  requestId: string;
  code: string;
  message: string;
  fieldErrors?: Record<string, string[]>;
};

export function sendApiError(
  response: Response,
  status: number,
  code: string,
  message: string,
  fieldErrors?: Record<string, string[]>,
): void {
  const body: ApiErrorBody = {
    requestId: response.locals.requestId as string,
    code,
    message,
  };
  if (fieldErrors) body.fieldErrors = fieldErrors;
  response.status(status).json(body);
}
