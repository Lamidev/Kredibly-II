import { z } from "zod";
import { phoneNumberSchema } from "./common";

export const checkoutItemSchema = z.object({
  productId: z.string().trim().min(1, "Product ID is required"),
  variantId: z.string().trim().optional().nullable(),
  quantity: z.coerce.number().int().min(1, "Quantity must be at least 1"),
});

export const initializeCheckoutSchema = z.object({
  storeSlug: z.string().trim().min(1, "Store slug is required"),
  customer: z.object({
    fullName: z.string().trim().min(2, "Full name must be at least 2 characters").max(100),
    phoneNumber: phoneNumberSchema,
    email: z.string().trim().email("Invalid email address").optional().or(z.literal("")),
    address: z.string().trim().min(5, "Delivery address must be at least 5 characters").max(250),
    state: z.string().trim().min(2, "State is required").max(60),
    city: z.string().trim().max(80).optional(),
  }),
  items: z.array(checkoutItemSchema).min(1, "At least one item is required in cart"),
  notes: z.string().trim().max(300).optional(),
  promoCode: z.string().trim().max(40).optional().nullable(),
  paymentMethod: z.enum(["BANK_TRANSFER", "OPAY", "CARD"]).default("BANK_TRANSFER"),
});

export const validatePromoSchema = z.object({
  storeSlug: z.string().min(1, "Store slug is required"),
  code: z.string().trim().min(1, "Promo code is required").max(40),
  subtotal: z.coerce.number().min(0),
});

export type InitializeCheckoutInput = z.infer<typeof initializeCheckoutSchema>;
