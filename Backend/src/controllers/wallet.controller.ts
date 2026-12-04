import { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { WalletService } from "../services/wallet.service";
import { bankDetailsSchema } from "../validators/auth.validator";

const verifyBankSchema = z.object({
  bankCode: z.string().trim().regex(/^\d{3,6}$/, "Valid bank code is required"),
  accountNumber: z.string().trim().regex(/^\d{10}$/, "Account number must be 10 digits"),
});

const withdrawAmountSchema = z.object({
  amount: z.coerce
    .number()
    .finite("Enter a valid withdrawal amount")
    .min(110, "Minimum withdrawal amount is ₦110 (₦100 net after ₦10 transfer fee)"),
});

const withdrawExecuteSchema = withdrawAmountSchema.extend({
  otp: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit confirmation code"),
});

const kycSchema = z.object({
  idType: z.enum(["NIN", "BVN"]),
  idNumber: z.string().trim().regex(/^\d{11}$/, "Enter a valid 11-digit NIN or BVN"),
});

export class WalletController {
  static async getWallet(req: Request, res: Response, next: NextFunction) {
    try {
      const storeId = req.storeId!;
      const data = await WalletService.getWalletData(storeId);

      return res.status(200).json({
        success: true,
        data,
      });
    } catch (error) {
      next(error);
    }
  }

  static async verifyBank(req: Request, res: Response, next: NextFunction) {
    try {
      const { bankCode, accountNumber } = verifyBankSchema.parse(req.body);
      const data = await WalletService.verifyBankAccount(bankCode, accountNumber);

      return res.status(200).json({
        success: true,
        message: "Bank account verified successfully",
        data,
      });
    } catch (error) {
      next(error);
    }
  }

  static async requestBankChangeOtp(req: Request, res: Response, next: NextFunction) {
    try {
      const storeId = req.storeId!;
      const data = await WalletService.requestBankChangeOtp(storeId);

      return res.status(200).json({
        success: true,
        message: data.message,
        data,
      });
    } catch (error) {
      next(error);
    }
  }

  static async updateBankDetails(req: Request, res: Response, next: NextFunction) {
    try {
      const storeId = req.storeId!;
      const { bankName, bankCode, accountNumber, accountName, otp } =
        bankDetailsSchema.parse(req.body);

      const data = await WalletService.updateBankDetails(storeId, {
        bankName,
        bankCode,
        accountNumber,
        accountName,
        otp,
      });

      return res.status(200).json({
        success: true,
        message: "Payout bank details updated successfully",
        data,
      });
    } catch (error) {
      next(error);
    }
  }

  static async requestWithdrawalOtp(req: Request, res: Response, next: NextFunction) {
    try {
      const storeId = req.storeId!;
      const { amount } = withdrawAmountSchema.parse(req.body);
      const data = await WalletService.requestWithdrawalOtp(storeId, amount);

      return res.status(200).json({
        success: true,
        message: data.message,
        data,
      });
    } catch (error) {
      next(error);
    }
  }

  static async withdraw(req: Request, res: Response, next: NextFunction) {
    try {
      const storeId = req.storeId!;
      const { amount, otp } = withdrawExecuteSchema.parse(req.body);

      const result = await WalletService.withdrawFunds(storeId, amount, otp);

      return res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  static async submitKyc(req: Request, res: Response, next: NextFunction) {
    try {
      const storeId = req.storeId!;
      const { idType, idNumber } = kycSchema.parse(req.body);

      const data = await WalletService.submitKycVerification(storeId, idType, idNumber);

      return res.status(200).json({
        success: true,
        message: data.message,
        data,
      });
    } catch (error) {
      next(error);
    }
  }
}
