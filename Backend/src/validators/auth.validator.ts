import { z } from "zod";
import { phoneNumberSchema } from "./common";

const strongPasswordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .regex(/[A-Z]/, "Password must include an uppercase letter")
  .regex(/[a-z]/, "Password must include a lowercase letter")
  .regex(/\d/, "Password must include a number");

export const registerSchema = z.object({
  fullName: z.string().trim().min(2, "Full name must be at least 2 characters").max(100),
  email: z.string().trim().email("Invalid email address"),
  phoneNumber: phoneNumberSchema,
  password: strongPasswordSchema,
  storeName: z.string().trim().min(2, "Store name must be at least 2 characters").max(80),
  slug: z.string().trim().optional(),
  description: z.string().trim().max(300, "Keep description under 300 characters").optional(),
});

export const loginSchema = z.object({
  emailOrPhone: z.string().trim().min(1, "Email or phone number is required"),
  password: z.string().min(1, "Password is required"),
});

export const bankDetailsSchema = z.object({
  bankCode: z.string().trim().regex(/^\d{3,6}$/, "Valid bank code is required"),
  bankName: z.string().trim().min(2, "Bank name is required"),
  accountNumber: z.string().trim().regex(/^\d{10}$/, "Account number must be exactly 10 digits"),
  accountName: z.string().trim().min(2, "Account name is required"),
  otp: z.string().trim().regex(/^\d{6}$/, "Confirmation code must be 6 digits").optional(),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address"),
});

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(1, "Reset token is required"),
  newPassword: strongPasswordSchema,
});

export const verifyEmailSchema = z.object({
  email: z.string().email("Invalid email address"),
  code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit verification code"),
});

export const resendVerificationSchema = z.object({
  email: z.string().email("Invalid email address"),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type BankDetailsInput = z.infer<typeof bankDetailsSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
