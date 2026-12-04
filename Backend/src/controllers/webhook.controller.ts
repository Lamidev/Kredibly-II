import { Request, Response, NextFunction } from "express";
import { ENV } from "../config/env";
import { prisma } from "../config/db";
import { OrderService } from "../services/order.service";
import { NombaService } from "../services/nomba.service";
import { PaystackService } from "../services/paystack.service";
import { SubscriptionService } from "../services/subscription.service";

async function getExpectedAmountNaira(reference: string): Promise<number | null> {
  if (reference.startsWith("SUB-")) {
    const payment = await prisma.subscriptionPayment.findUnique({
      where: { reference },
      select: { amount: true },
    });
    return payment ? Number(payment.amount) : null;
  }

  const order = await prisma.order.findFirst({
    where: {
      OR: [{ paymentRef: reference }, { orderNumber: reference }],
    },
    select: { totalAmount: true },
  });
  return order ? Number(order.totalAmount) : null;
}

export class WebhookController {
  static async handleNomba(
    req: Request & { rawBody?: Buffer },
    res: Response,
    next: NextFunction
  ) {
    try {
      const signature = (req.headers["nomba-sig-value"] ||
        req.headers["nomba-signature"] ||
        req.headers["x-nomba-signature"] ||
        req.headers["x-webhook-signature"]) as string | undefined;

      const body = req.body || {};
      const data = body.data || body;
      const tx = data.transaction || data.order || data.account || {};
      let reference: string | undefined =
        data.virtualAccountReference ||
        tx.virtualAccountReference ||
        tx.aliasAccountRef ||
        tx.accountRef ||
        data.orderReference ||
        tx.orderReference ||
        data.accountRef ||
        data.reference;

      if (!reference) {
        const rawStr = JSON.stringify(body);
        const match = rawStr.match(/KRD-[A-Z0-9-]+|REF-[0-9-]+|SUB-NB-[0-9-]+/);
        if (match) {
          reference = match[0];
        }
      }

      if (reference) {
        const expectedAmount = await getExpectedAmountNaira(reference);
        if (!expectedAmount || expectedAmount <= 0) {
          console.warn(`⚠️ Nomba webhook ignored for unknown reference: ${reference}`);
          return res.status(200).json({ status: "ignored" });
        }

        const hasNombaSecret = Boolean(
          ENV.NOMBA_WEBHOOK_SECRET || ENV.NOMBA_PRIVATE_KEY
        );
        const payload = req.rawBody ?? JSON.stringify(body);
        const sigValid =
          Boolean(signature && hasNombaSecret) &&
          NombaService.verifyWebhookSignature(signature!, payload);

        const webhookPaidAmount = Number(
          tx.transactionAmount ?? tx.amount ?? data.amount ?? 0
        );
        const webhookAmountOk =
          !webhookPaidAmount || webhookPaidAmount >= expectedAmount - 1;

        // Verify either by HMAC signature (with amount check) OR by querying Nomba API directly for the EXACT expected amount
        let apiVerified = false;
        if (!sigValid && (reference.startsWith("KRD-") || reference.startsWith("SUB-NB-"))) {
          apiVerified = await NombaService.verifyVirtualAccountPayment(
            reference,
            expectedAmount
          );
        }

        if ((sigValid && webhookAmountOk) || apiVerified || ENV.NODE_ENV !== "production") {
          console.log(
            `⚡ Processing verified Nomba payment webhook for ref: ${reference}`
          );
          if (reference.startsWith("SUB-NB-")) {
            await SubscriptionService.completeNombaWebhook(reference);
          } else {
            await OrderService.completePayment(reference);
          }
        } else {
          console.warn(
            `⚠️ Nomba webhook for ${reference} rejected (signature/amount mismatch)`
          );
        }
      }

      return res.status(200).json({ status: "success" });
    } catch (error) {
      console.error("Nomba Webhook Handler Error:", error);
      return res.status(200).json({ received: true, error: "Processing logged" });
    }
  }

  static async handlePaystack(
    req: Request & { rawBody?: Buffer },
    res: Response,
    _next: NextFunction
  ) {
    try {
      const signature = req.headers["x-paystack-signature"] as
        | string
        | undefined;
      const body = req.body || {};
      const rawPayload = req.rawBody ?? JSON.stringify(body);

      const sigValid =
        Boolean(signature && ENV.PAYSTACK_SECRET_KEY) &&
        PaystackService.verifyWebhookSignature(signature!, rawPayload);

      if (!sigValid && ENV.NODE_ENV === "production") {
        console.warn("⚠️ Invalid Paystack webhook signature rejected");
        return res.status(401).json({ status: "invalid_signature" });
      }

      if (body.event === "charge.success") {
        const reference: string | undefined = body.data?.reference;
        if (reference) {
          const currency = String(body.data?.currency || "NGN").toUpperCase();
          const paidNaira = Number(body.data?.amount || 0) / 100;
          const expectedAmount = await getExpectedAmountNaira(reference);

          if (currency !== "NGN") {
            console.warn(`⚠️ Paystack webhook currency mismatch (${currency}) for ref: ${reference}`);
            return res.status(200).json({ status: "ignored" });
          }

          if (!expectedAmount || paidNaira < expectedAmount - 1) {
            console.warn(
              `⚠️ Paystack webhook underpayment/unknown ref rejected: ${reference} (paid ₦${paidNaira}, expected ₦${expectedAmount})`
            );
            return res.status(200).json({ status: "ignored" });
          }

          console.log(
            `⚡ Processing verified Paystack payment webhook for ref: ${reference}`
          );
          if (reference.startsWith("SUB-")) {
            await SubscriptionService.completeNombaWebhook(reference);
          } else {
            await OrderService.completePayment(reference);
          }
        }
      }

      return res.status(200).json({ status: "success" });
    } catch (error) {
      console.error("Paystack Webhook Handler Error:", error);
      return res.status(200).json({ received: true, error: "Processing logged" });
    }
  }
}
