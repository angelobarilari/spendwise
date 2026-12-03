import { z } from "zod";
import {
  currencySchema,
  entityIdSchema,
  idempotencyKeySchema,
  moneyMinorSchema,
  timeZoneSchema,
  versionSchema,
} from "./common.js";
import { civilDateSchema } from "./common.js";

export const walletSchema = z
  .object({
    id: entityIdSchema,
    name: z.string().trim().min(1).max(80),
    currency: currencySchema,
    openingBalanceMinor: moneyMinorSchema,
    snapshotLocalDate: civilDateSchema,
    snapshotAtUtc: z.string().datetime().optional(),
    snapshotLocalDateTime: z.string().min(16).max(40).optional(),
    snapshotTimeZone: timeZoneSchema.optional(),
    timeZone: timeZoneSchema,
    version: versionSchema,
    createdAt: z.string().datetime().optional(),
    updatedAt: z.string().datetime().optional(),
  })
  .strict();

export const createWalletSchema = z
  .object({
    idempotencyKey: idempotencyKeySchema,
    name: z.string().trim().min(1).max(80),
    currency: currencySchema,
    openingBalanceMinor: moneyMinorSchema,
    snapshotAtUtc: z.string().datetime(),
    timeZone: timeZoneSchema,
  })
  .strict();

export const createWalletResponseSchema = z
  .object({
    wallet: walletSchema,
  })
  .strict();

export const updateWalletSchema = z
  .object({
    idempotencyKey: idempotencyKeySchema,
    expectedVersion: versionSchema,
    name: z.string().trim().min(1).max(80).optional(),
    timeZone: timeZoneSchema.optional(),
  })
  .strict()
  .refine((value) => value.name !== undefined || value.timeZone !== undefined, {
    message: "At least one wallet field must be updated",
  });

export const reserveSchema = z
  .object({
    amountMinor: moneyMinorSchema.nonnegative(),
    label: z.string().trim().max(80).optional(),
    version: versionSchema,
    updatedAt: z.string().datetime().optional(),
  })
  .strict();

export const updateReserveSchema = z
  .object({
    idempotencyKey: idempotencyKeySchema,
    expectedVersion: versionSchema,
    amountMinor: moneyMinorSchema.nonnegative(),
    label: z.string().trim().max(80).optional(),
  })
  .strict();

export type Wallet = z.infer<typeof walletSchema>;
export type CreateWallet = z.infer<typeof createWalletSchema>;
export type CreateWalletResponse = z.infer<typeof createWalletResponseSchema>;
export type UpdateWallet = z.infer<typeof updateWalletSchema>;
export type Reserve = z.infer<typeof reserveSchema>;
export type UpdateReserve = z.infer<typeof updateReserveSchema>;
