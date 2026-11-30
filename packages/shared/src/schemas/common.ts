import { z } from 'zod';

/**
 * Canonical RFC 4122 UUIDv4 regex (case-insensitive).
 * Used alongside z.string().uuid() per docs/TECHNICAL_DECISIONS.md ADR-009.
 */
export const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const uuidSchema = z
  .string()
  .uuid()
  .regex(UUID_V4_REGEX, 'Identifier must be a valid RFC 4122 UUIDv4.');

export const uuidParamSchema = z.strictObject({
  id: uuidSchema,
});

/**
 * Safely parses boolean query parameters ('true' / 'false' or boolean),
 * avoiding JavaScript Boolean('false') === true coercion pitfalls.
 */
export const booleanQueryParamSchema = z.union([
  z.boolean(),
  z.enum(['true', 'false']).transform((val) => val === 'true'),
]);

/**
 * Safely parses positive integer query parameters from integer numbers or /^\d+$/ strings,
 * rejecting arrays (e.g. ?page[]=1), booleans, floats, empty strings, and non-positive values.
 */
export function positiveIntQueryParamSchema(defaultValue: number, max?: number) {
  const targetSchema =
    max !== undefined
      ? z.number().int().min(1).max(max)
      : z.number().int().min(1).max(Number.MAX_SAFE_INTEGER);

  return z
    .union([
      z.number().int(),
      z
        .string()
        .regex(/^\d+$/, 'Must be a positive integer.')
        .transform((val) => Number(val)),
    ])
    .pipe(targetSchema)
    .default(defaultValue);
}

const ISO_DATE_OR_DATETIME_REGEX =
  /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,6})?(?:Z|([+-]\d{2}):(\d{2})))?$/;

export const isoDateOrDateTimeSchema = z
  .string()
  .trim()
  .regex(ISO_DATE_OR_DATETIME_REGEX, 'Must be a valid ISO 8601 date or timestamp.')
  .refine(
    (val) => {
      const match = ISO_DATE_OR_DATETIME_REGEX.exec(val);
      if (!match) {
        return false;
      }

      const year = Number(match[1]);
      const month = Number(match[2]);
      const day = Number(match[3]);

      if (month < 1 || month > 12 || day < 1 || day > 31) {
        return false;
      }

      const utcDate = new Date(Date.UTC(year, month - 1, day));
      if (year < 100) {
        utcDate.setUTCFullYear(year);
      }

      if (
        utcDate.getUTCFullYear() !== year ||
        utcDate.getUTCMonth() !== month - 1 ||
        utcDate.getUTCDate() !== day
      ) {
        return false;
      }

      if (match[4] !== undefined) {
        const hour = Number(match[4]);
        const minute = Number(match[5]);
        const second = Number(match[6]);
        if (hour > 23 || minute > 59 || second > 59) {
          return false;
        }
      }

      if (match[7] !== undefined) {
        const offsetHours = Math.abs(Number(match[7]));
        const offsetMinutes = Number(match[8]);
        if (offsetHours > 23 || offsetMinutes > 59) {
          return false;
        }
      }

      return !Number.isNaN(Date.parse(val));
    },
    {
      message: 'Must be a valid calendar date/time.',
    },
  );

/**
 * Admin-provisioned / reset password complexity policy (docs/API_CONTRACT.md §4.4):
 * 12..128 chars containing uppercase, lowercase, digit, and special character.
 */
export const passwordPolicySchema = z
  .string()
  .min(12, 'Password must be at least 12 characters.')
  .max(128, 'Password must not exceed 128 characters.')
  .refine(
    (val) =>
      /[A-Z]/.test(val) &&
      /[a-z]/.test(val) &&
      /[0-9]/.test(val) &&
      /[^A-Za-z0-9]/.test(val),
    {
      message:
        'Password must include uppercase, lowercase, numeric, and special characters.',
    },
  );
