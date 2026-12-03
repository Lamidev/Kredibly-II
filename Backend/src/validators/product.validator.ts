import { z } from "zod";

export const variantSchema = z.object({
  id: z.string().optional(),
  name: z
    .string()
    .trim()
    .min(1, "Variant name is required")
    .max(80)
    .refine((v) => /[a-zA-Z]/.test(v), "Variant name must include letters"),
  price: z.coerce.number().min(50, "Variant price must be at least ₦50"),
  stockQuantity: z.coerce.number().int().min(0, "Stock cannot be negative"),
  sku: z.string().trim().max(50).optional(),
});

export const attributeSchema = z.object({
  label: z.string().trim().min(1, "Detail name is required").max(40),
  value: z.string().trim().min(1, "Detail value is required").max(120),
});

const baseProductFields = z.object({
  title: z
    .string()
    .trim()
    .min(2, "Product title must be at least 2 characters")
    .max(150)
    .refine((v) => /[a-zA-Z]/.test(v), "Product title must include letters"),
  description: z
    .string()
    .trim()
    .min(5, "Product description is required (at least 5 characters)")
    .max(4000),
  category: z.string().trim().max(60).optional().nullable(),
  brand: z.string().trim().max(60).optional().nullable(),
  attributes: z.array(attributeSchema).max(10).optional().nullable(),
  basePrice: z.coerce.number().min(100, "Base price must be at least ₦100"),
  comparePrice: z.coerce
    .number()
    .min(100, "Original price must be at least ₦100")
    .optional()
    .nullable(),
  images: z.array(z.string().trim().min(1)).max(10, "Maximum 10 images allowed per product"),
  stockQuantity: z.coerce.number().int().min(0, "Stock cannot be negative").default(1),
  isFeatured: z.boolean().default(false),
  hasVariants: z.boolean().default(false),
  variants: z.array(variantSchema).optional(),
});

export const createProductSchema = baseProductFields.refine(
  (data) =>
    data.comparePrice === null ||
    data.comparePrice === undefined ||
    data.comparePrice > data.basePrice,
  {
    message: "Compare-at (original) price must be higher than selling price",
    path: ["comparePrice"],
  }
);

export const updateProductSchema = baseProductFields.partial().refine(
  (data) =>
    data.comparePrice === null ||
    data.comparePrice === undefined ||
    data.basePrice === undefined ||
    data.comparePrice > data.basePrice,
  {
    message: "Compare-at (original) price must be higher than selling price",
    path: ["comparePrice"],
  }
);

export const updateStockSchema = z.object({
  stockQuantity: z.coerce.number().int().min(0),
  isActive: z.boolean().optional(),
  isFeatured: z.boolean().optional(),
});

export type CreateProductInput = z.infer<typeof createProductSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;
export type UpdateStockInput = z.infer<typeof updateStockSchema>;
