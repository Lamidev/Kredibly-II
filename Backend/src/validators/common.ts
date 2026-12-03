import { z } from "zod";

/**
 * Validates Nigerian or international phone numbers (10-15 digits, optional leading +).
 */
export const phoneNumberSchema = z
  .string()
  .trim()
  .regex(/^\+?[0-9\s()-]{10,20}$/, "Enter a valid phone number (digits only)")
  .refine((val) => {
    const digits = val.replace(/\D/g, "");
    return digits.length >= 10 && digits.length <= 15;
  }, "Phone number must contain 10 to 15 digits");

/**
 * Validates optional ISO/YYYY-MM-DD date strings so malformed inputs return 400.
 */
export const optionalValidDateSchema = z
  .string()
  .trim()
  .refine(
    (val) => !val || !Number.isNaN(Date.parse(val)),
    "Enter a valid date"
  )
  .optional()
  .nullable();
