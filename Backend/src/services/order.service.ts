import crypto from "crypto";
import { prisma } from "../config/db";
import { ENV } from "../config/env";
import { AppError } from "../middleware/errorHandler";
import { InitializeCheckoutInput } from "../validators/order.validator";
import { EmailService } from "./email.service";
import { PaymentGateway } from "./payment.gateway";
import { PushService } from "./push.service";
import { calculateShippingFee } from "../utils/shipping";
import { getOrderBaseAmount } from "../utils/orderAmount";

export class OrderService {
  /**
   * Preview/validate a promo code during checkout
   */
  static async validatePromoPreview(
    storeSlug: string,
    code: string,
    subtotal: number
  ) {
    const store = await prisma.store.findUnique({
      where: { slug: storeSlug.toLowerCase().trim() },
      select: { id: true, isActive: true },
    });
    if (!store || !store.isActive) {
      throw new AppError("Store is currently unavailable", 404);
    }

    const cleanCode = code.trim().toUpperCase();
    const promo = await prisma.promoCode.findUnique({
      where: { storeId_code: { storeId: store.id, code: cleanCode } },
    });

    if (!promo || !promo.isActive) {
      throw new AppError("Invalid or inactive promo code", 400);
    }
    if (promo.expiresAt && promo.expiresAt < new Date()) {
      throw new AppError("This promo code has expired", 400);
    }
    if (promo.maxUses !== null && promo.usedCount >= promo.maxUses) {
      throw new AppError("This promo code has reached its usage limit", 400);
    }
    const minOrder = promo.minOrderAmount ? Number(promo.minOrderAmount) : 0;
    if (minOrder > 0 && subtotal < minOrder) {
      throw new AppError(
        `Minimum order of ₦${minOrder.toLocaleString()} required for this promo code`,
        400
      );
    }

    const rawDiscount =
      promo.discountType === "PERCENTAGE"
        ? Math.round(subtotal * (Number(promo.discountValue) / 100) * 100) / 100
        : Number(promo.discountValue);
    const discountAmount = Math.min(subtotal, Math.max(0, rawDiscount));

    return {
      code: promo.code,
      discountType: promo.discountType,
      discountValue: Number(promo.discountValue),
      discountAmount,
    };
  }
  /**
   * Initialize a checkout order and request Nomba payment authorization
   */
  static async initializeCheckout(input: InitializeCheckoutInput) {
    // 1. Resolve store and wallet
    const store = await prisma.store.findUnique({
      where: { slug: input.storeSlug.toLowerCase().trim() },
      include: { wallet: true },
    });

    if (!store || !store.isActive) {
      throw new AppError("Store is currently unavailable", 404);
    }

    if (!store.wallet) {
      throw new AppError("Store wallet is not initialized", 400);
    }

    // 2. Fetch and validate all items & prices from database
    let subtotal = 0;
    const validatedItems: Array<{
      productId: string;
      variantId?: string | null;
      productTitle: string;
      variantName?: string | null;
      unitPrice: number;
      quantity: number;
      subtotal: number;
    }> = [];

    for (const item of input.items) {
      const product = await prisma.product.findFirst({
        where: { id: item.productId, storeId: store.id, isActive: true },
        include: { variants: true },
      });

      if (!product) {
        throw new AppError(`Product not available or has been removed`, 400);
      }

      let unitPrice = Number(product.basePrice);
      let variantName: string | null = null;
      let availableStock = product.stockQuantity;

      if (item.variantId) {
        const variant = product.variants.find((v) => v.id === item.variantId);
        if (!variant) {
          throw new AppError(`Selected variant not found for ${product.title}`, 400);
        }
        unitPrice = Number(variant.price);
        variantName = variant.name;
        availableStock = variant.stockQuantity;
      }

      if (availableStock < item.quantity) {
        throw new AppError(
          `Sorry, only ${availableStock} unit(s) of "${product.title}" are left in stock`,
          400
        );
      }

      const itemSubtotal = unitPrice * item.quantity;
      subtotal += itemSubtotal;

      validatedItems.push({
        productId: product.id,
        variantId: item.variantId || null,
        productTitle: product.title,
        variantName,
        unitPrice,
        quantity: item.quantity,
        subtotal: itemSubtotal,
      });
    }

    // 3. Find or Upsert Customer safely by Phone Number OR Email (prevents P2002 unique email collision)
    const cleanPhone = input.customer.phoneNumber.trim();
    const cleanEmail = input.customer.email?.trim().toLowerCase() || null;

    let existingCustomer = await prisma.customer.findUnique({
      where: {
        storeId_phoneNumber: {
          storeId: store.id,
          phoneNumber: cleanPhone,
        },
      },
    });

    if (!existingCustomer && cleanEmail) {
      existingCustomer = await prisma.customer.findFirst({
        where: {
          storeId: store.id,
          email: { equals: cleanEmail, mode: "insensitive" },
        },
      });
    }

    const customer = existingCustomer
      ? existingCustomer.isRegistered
        ? existingCustomer
        : await prisma.customer.update({
            where: { id: existingCustomer.id },
            data: {
              fullName: input.customer.fullName.trim(),
              address: input.customer.address.trim(),
              state: input.customer.state.trim(),
              city: input.customer.city?.trim() || null,
              // Only update email if it doesn't belong to another customer in this store
              ...(cleanEmail && !existingCustomer.email ? { email: cleanEmail } : {}),
            },
          })
      : await prisma.customer.create({
          data: {
            storeId: store.id,
            fullName: input.customer.fullName.trim(),
            phoneNumber: cleanPhone,
            address: input.customer.address.trim(),
            state: input.customer.state.trim(),
            city: input.customer.city?.trim() || null,
            email: cleanEmail,
          },
        });

    // 4. Generate unique Order Number & Payment Reference
    const orderNumber = `KRD-${Date.now().toString().slice(-4)}${Math.floor(100 + Math.random() * 900)}`;
    const paymentRef = `REF-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;

    // 5. Server-side Shipping, Promo Discount & Protection Fee Calculation
    const shippingFee = calculateShippingFee(
      store.shippingConfig,
      input.customer.state,
      subtotal
    );

    let appliedPromoCode: string | null = null;
    let discountAmount = 0;

    if (input.promoCode && input.promoCode.trim()) {
      const promoResult = await OrderService.validatePromoPreview(
        store.slug,
        input.promoCode,
        subtotal
      );
      appliedPromoCode = promoResult.code;
      discountAmount = promoResult.discountAmount;
    }

    const discountedSubtotal = Math.max(0, subtotal - discountAmount);

    // Gateway fee:
    // - On Starter (Free), shoppers always cover Paystack's processing fee so Kredibly's 1.5% stays pure margin.
    // - On Paid tiers, shoppers cover Paystack's fee by default (passFeeToCustomer = true), unless merchant opts to absorb it.
    let protectionFee = 0;
    const shouldPassGatewayFee =
      store.subscriptionTier === "STARTER" || store.passFeeToCustomer;
    if (shouldPassGatewayFee) {
      const baseCharge = discountedSubtotal + shippingFee;
      protectionFee = PaymentGateway.calculateCustomerCheckoutFee(baseCharge);
    }
    const totalAmount = discountedSubtotal + shippingFee + protectionFee;

    // 6. Create Order and OrderItems (and atomically increment promo usage if applied)
    const order = await prisma.$transaction(async (tx) => {
      if (appliedPromoCode) {
        const promoRecord = await tx.promoCode.findUnique({
          where: {
            storeId_code: { storeId: store.id, code: appliedPromoCode },
          },
        });
        if (!promoRecord || !promoRecord.isActive) {
          throw new AppError("Promo code is no longer valid", 400);
        }
        if (
          promoRecord.maxUses !== null &&
          promoRecord.usedCount >= promoRecord.maxUses
        ) {
          throw new AppError("Promo code usage limit reached", 400);
        }
        await tx.promoCode.update({
          where: { id: promoRecord.id },
          data: { usedCount: { increment: 1 } },
        });
      }

      return tx.order.create({
        data: {
          orderNumber,
          storeId: store.id,
          customerId: customer.id,
          subtotal,
          shippingFee,
          discountAmount,
          promoCode: appliedPromoCode,
          totalAmount,
          orderStatus: "PENDING",
          paymentStatus: "UNPAID",
          paymentRef,
          notes: input.notes?.trim() || null,
          items: {
            create: validatedItems.map((item) => ({
              productId: item.productId,
              variantId: item.variantId,
              productTitle: item.productTitle,
              variantName: item.variantName,
              unitPrice: item.unitPrice,
              quantity: item.quantity,
              subtotal: item.subtotal,
            })),
          },
        },
        include: {
          items: true,
        },
      });
    });

    // Record daily checkout start metric (non-blocking)
    const watDate = new Date(Date.now() + 60 * 60 * 1000).toISOString().slice(0, 10);
    prisma.storeDailyMetric
      .upsert({
        where: { storeId_date: { storeId: store.id, date: watDate } },
        update: { checkoutStarts: { increment: 1 } },
        create: { storeId: store.id, date: watDate, checkoutStarts: 1 },
      })
      .catch(() => {});

    const customerEmail =
      input.customer.email || `customer-${customer.id}@kredibly.internal`;

    // 7. Handle Payment Method: Bank Transfer (Dynamic Virtual Account) vs OPay / Card Checkout
    if (input.paymentMethod === "BANK_TRANSFER") {
      let virtualAccount: {
        accountNumber: string;
        bankName: string;
        accountName: string;
        reference: string;
        expiresAt: string;
      };

      try {
        if (PaymentGateway.isConfigured()) {
          virtualAccount = await PaymentGateway.createDynamicVirtualAccount({
            amount: totalAmount,
            orderNumber,
            merchantName: store.name,
            customerEmail,
          });

          // Update order with virtual account reference
          await prisma.order.update({
            where: { id: order.id },
            data: { paymentRef: virtualAccount.reference },
          });
        } else {
          // Dev fallback test virtual account
          virtualAccount = {
            accountNumber: `99${orderNumber.replace(/\D/g, "").padEnd(8, "0").slice(0, 8)}`,
            bankName: "Kredibly Test Bank (Dev Mode)",
            accountName: `Kredibly / ${store.name}`,
            reference: paymentRef,
            expiresAt: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
          };
        }
      } catch (err: any) {
        console.error(
          `${PaymentGateway.getActiveProvider()} DVA creation failed:`,
          err.message
        );
        if (ENV.NODE_ENV === "production") {
          throw new AppError(
            "Could not generate a bank transfer account right now. Please try OPay / Card or try again.",
            502
          );
        }
        virtualAccount = {
          accountNumber: `99${orderNumber.replace(/\D/g, "").padEnd(8, "0").slice(0, 8)}`,
          bankName: "Kredibly Test Bank (Dev Mode)",
          accountName: `Kredibly / ${store.name}`,
          reference: paymentRef,
          expiresAt: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
        };
      }

      return {
        orderId: order.id,
        orderNumber: order.orderNumber,
        paymentRef: virtualAccount.reference,
        totalAmount,
        paymentMethod: "BANK_TRANSFER",
        virtualAccount,
      };
    }

    // 8. Checkout Authorization (OPay / Card Hosted Checkout via Active PaymentGateway)
    let authorizationUrl = "";
    const callbackUrl = ENV.FRONTEND_URL.includes("localhost")
      ? `${ENV.FRONTEND_URL}/${store.slug}/orders/${orderNumber}?confirmed=1`
      : `https://${store.slug}.kredibly.shop/orders/${orderNumber}?confirmed=1`;

    const channels =
      input.paymentMethod === "OPAY" || input.paymentMethod === "CARD"
        ? ["bank_transfer", "mobile_money", "card", "ussd", "bank", "qr"]
        : ["bank_transfer", "card", "mobile_money", "ussd"];

    if (PaymentGateway.isConfigured()) {
      try {
        authorizationUrl = await PaymentGateway.createCheckoutOrder({
          amount: totalAmount,
          orderReference: paymentRef,
          customerEmail,
          customerName: customer.fullName,
          callbackUrl,
          channels,
        });
      } catch (err: any) {
        console.error(
          `${PaymentGateway.getActiveProvider()} checkout initialization error:`,
          err.message
        );
        throw new AppError("Payment gateway initialization failed. Try again.", 502);
      }
    } else {
      // Development simulated fallback URL
      authorizationUrl = `${ENV.FRONTEND_URL}/${store.slug}/orders/${orderNumber}?simulated=true&ref=${paymentRef}`;
    }

    return {
      orderId: order.id,
      orderNumber: order.orderNumber,
      paymentRef: order.paymentRef,
      totalAmount,
      paymentMethod: input.paymentMethod,
      authorizationUrl,
    };
  }

  /**
   * Complete payment (used by Nomba webhook & dev simulator)
   */
  static async completePayment(paymentReference: string) {
    const result = await prisma.$transaction(async (tx) => {
      // 1. Find Order by payment reference or orderNumber
      const order = await tx.order.findFirst({
        where: {
          OR: [
            { paymentRef: paymentReference },
            { orderNumber: paymentReference },
          ],
        },
        include: {
          items: true,
          customer: true,
          store: {
            include: { wallet: true, owner: true },
          },
        },
      });

      if (!order) {
        throw new AppError("Order with this payment reference not found", 404);
      }

      // Idempotency: If already paid, return existing order
      if (order.paymentStatus === "PAID") {
        return {
          success: true,
          message: "Order is already paid",
          order,
          items: order.items,
          customer: order.customer,
          owner: order.store.owner,
          storeName: order.store.name,
          alreadyPaid: true,
        };
      }

      // Atomically claim the order so concurrent webhook + polling calls cannot double-credit
      const claimed = await tx.order.updateMany({
        where: {
          id: order.id,
          paymentStatus: { not: "PAID" },
        },
        data: {
          orderStatus: "PAID",
          paymentStatus: "PAID",
        },
      });

      if (claimed.count === 0) {
        return {
          success: true,
          message: "Order is already paid",
          order: { ...order, orderStatus: "PAID", paymentStatus: "PAID" },
          items: order.items,
          customer: order.customer,
          owner: order.store.owner,
          storeName: order.store.name,
          alreadyPaid: true,
        };
      }

      // 2. Atomically decrement stock for all products and variants
      for (const item of order.items) {
        await tx.product.update({
          where: { id: item.productId },
          data: {
            stockQuantity: {
              decrement: item.quantity,
            },
          },
        });

        if (item.variantId) {
          await tx.productVariant.update({
            where: { id: item.variantId },
            data: {
              stockQuantity: {
                decrement: item.quantity,
              },
            },
          });
        }
      }

      // 3. Load updated order record
      const updatedOrder = await tx.order.findUniqueOrThrow({
        where: { id: order.id },
      });

      // 4. Calculate net revenue and fee:
      //    - Paid tiers (STARTER_PLUS / PRO / BUSINESS): 0% Kredibly commission; buyer covers Paystack fee by default
      //      (merchant receives 100% intact) or merchant absorbs Paystack fee if passFeeToCustomer is disabled.
      //    - Starter tier: 1.5% Kredibly platform fee on orderBaseAmount (buyer covers Paystack fee at checkout).
      const totalAmount = Number(order.totalAmount);
      const orderBaseAmount =
        Math.max(0, Number(order.subtotal) - Number(order.discountAmount || 0)) +
        Number(order.shippingFee || 0);
      let platformFee = 0;
      let netAmount = 0;

      if (order.store.subscriptionTier === "STARTER") {
        const starterPlan = await tx.subscriptionPlan.findUnique({
          where: { tier: "STARTER" },
          select: { platformFeePercent: true },
        });
        const starterRate = starterPlan
          ? Number(starterPlan.platformFeePercent) / 100
          : 0.015;

        if (totalAmount > orderBaseAmount) {
          // Buyer covered Paystack fee at checkout; Kredibly deducts only its Starter % (1.5%)
          platformFee = Math.round(orderBaseAmount * starterRate * 100) / 100;
          netAmount = Math.round((orderBaseAmount - platformFee) * 100) / 100;
        } else {
          // Legacy in-flight Starter order without buyer checkout fee
          platformFee = Math.min(
            totalAmount,
            Math.max(10, Math.round(totalAmount * starterRate * 100) / 100)
          );
          netAmount = Math.round((totalAmount - platformFee) * 100) / 100;
        }
      } else if (totalAmount > orderBaseAmount) {
        // Paid tier with buyer covering Paystack fee — Merchant gets 100% of product + shipping!
        platformFee = 0;
        netAmount = orderBaseAmount;
      } else {
        // Paid tier absorbing gateway fee: 0% Kredibly commission, only gateway processing fee
        const gatewayFee = PaymentGateway.calculateGatewayFee(totalAmount);
        platformFee = Math.min(totalAmount, gatewayFee);
        netAmount = Math.round((totalAmount - platformFee) * 100) / 100;
      }

      // 5. Create Transaction audit record (record true order value so Gross - Fee = Net cleanly)
      const recordedGross = totalAmount > orderBaseAmount ? orderBaseAmount : totalAmount;
      const walletId = order.store.wallet!.id;
      await tx.transaction.create({
        data: {
          walletId,
          orderId: order.id,
          amount: recordedGross,
          platformFee,
          netAmount,
          type: "SALE",
          status: "COMPLETED",
          reference: paymentReference,
        },
      });

      // 6. On Paystack (T+1 settlement), hold new sales in escrowBalance (Pending Settlement)
      //    until next business day 8:00 AM WAT when Paystack clears into Paystack Balance.
      //    On Nomba (instant wallet), credit availableBalance directly.
      const useT1Pending = PaymentGateway.getActiveProvider() === "paystack";
      await tx.wallet.update({
        where: { id: walletId },
        data: useT1Pending
          ? { escrowBalance: { increment: netAmount } }
          : { availableBalance: { increment: netAmount } },
      });

      return {
        success: true,
        message: "Payment processed and available balance credited",
        order: updatedOrder,
        items: order.items,
        customer: order.customer,
        owner: order.store.owner,
        storeName: order.store.name,
        storeSlug: order.store.slug,
        storeEmail: order.store.contactEmail,
        orderBaseAmount,
        netAmount,
        alreadyPaid: false,
      };
    });

    // 7. Asynchronously dispatch confirmation emails on fresh payment (non-blocking)
    if (!result.alreadyPaid) {
      const itemsSummary = result.items
        ? result.items.map((i: any) => `${i.productTitle} (x${i.quantity})`).join(", ")
        : `Order #${result.order.orderNumber}`;
      const deliveryAddress = result.customer
        ? [result.customer.address, result.customer.city, result.customer.state]
            .filter(Boolean)
            .join(", ")
        : undefined;

      if (result.customer?.email) {
        EmailService.sendOrderReceiptToCustomer({
          to: result.customer.email,
          customerName: result.customer.fullName,
          orderNumber: result.order.orderNumber,
          storeName: result.storeName,
          storeSlug: result.storeSlug,
          storeEmail: result.storeEmail,
          totalAmount: Number(result.order.totalAmount),
          shippingFee: Number(result.order.shippingFee || 0),
          discountAmount: Number(result.order.discountAmount || 0),
          deliveryAddress,
          customerPhone: result.customer.phoneNumber,
          items: result.items?.map((i: any) => ({
            productTitle: i.productTitle,
            variantName: i.variantName,
            quantity: i.quantity,
            subtotal: Number(i.subtotal),
          })),
          itemsSummary,
        }).catch((err) => console.error("Customer email dispatch failed:", err));
      }

      const merchantOrderAmount =
        result.orderBaseAmount ?? getOrderBaseAmount(result.order);

      if (result.owner?.email) {
        EmailService.sendNewSaleAlertToMerchant({
          to: result.owner.email,
          merchantName: result.owner.fullName,
          storeName: result.storeName,
          orderNumber: result.order.orderNumber,
          customerName: result.customer.fullName,
          customerPhone: result.customer.phoneNumber,
          deliveryAddress,
          itemsSummary,
          totalAmount: merchantOrderAmount,
          netAmount: result.netAmount,
        }).catch((err) => console.error("Merchant alert dispatch failed:", err));
      }

      const formattedMerchantTotal = Number(merchantOrderAmount).toLocaleString("en-NG", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });

      PushService.sendStorePush(result.order.storeId, {
        title: `New Paid Order #${result.order.orderNumber}`,
        body: `${result.storeName} · ₦${formattedMerchantTotal} from ${result.customer.fullName}`,
        url: "/dashboard/orders",
      }).catch((err) => console.error("Push notification failed:", err));

      PushService.sendAdminPush({
        title: `New Sale: ${result.storeName}`,
        body: `#${result.order.orderNumber} · ₦${formattedMerchantTotal} from ${result.customer.fullName}`,
        url: "/admin/orders",
      }).catch((err) => console.error("Admin order push failed:", err));
    }

    return {
      success: true,
      message: result.message,
      order: result.order,
    };
  }

  /**
   * Get public order receipt and status by order number
   * Automatically reconciles pending Nomba DVA transfers so auto-detect & "I Have Transferred" work even if webhook delivery was delayed
   */
  static async getOrderDetails(orderNumber: string) {
    let order = await prisma.order.findUnique({
      where: { orderNumber },
      include: {
        items: {
          include: {
            product: {
              select: { images: true, slug: true },
            },
          },
        },
        customer: {
          select: {
            fullName: true,
            phoneNumber: true,
            address: true,
            city: true,
            state: true,
          },
        },
        store: {
          select: {
            name: true,
            slug: true,
            whatsappNumber: true,
            currency: true,
          },
        },
      },
    });

    if (!order) {
      throw new AppError("Order not found", 404);
    }

    if (
      order.paymentStatus !== "PAID" &&
      order.paymentRef &&
      (order.paymentRef.startsWith("KRD-") || order.paymentRef.startsWith("REF-"))
    ) {
      const isPaidOnGateway = await PaymentGateway.verifyPayment(
        order.paymentRef,
        Number(order.totalAmount)
      );
      if (isPaidOnGateway) {
        await OrderService.completePayment(order.paymentRef);
        const refreshed = await prisma.order.findUnique({
          where: { orderNumber },
          include: {
            items: {
              include: {
                product: {
                  select: { images: true, slug: true },
                },
              },
            },
            customer: {
              select: {
                fullName: true,
                phoneNumber: true,
                address: true,
                city: true,
                state: true,
              },
            },
            store: {
              select: {
                name: true,
                slug: true,
                whatsappNumber: true,
                currency: true,
              },
            },
          },
        });
        if (refreshed) {
          order = refreshed;
        }
      }
    }

    // Mask sensitive customer PII on unauthenticated receipt lookups
    const maskPhone = (phone?: string | null) => {
      if (!phone) return "";
      const clean = phone.trim();
      if (clean.length < 7) return "***";
      return `${clean.slice(0, 4)}****${clean.slice(-3)}`;
    };

    return {
      ...order,
      customer: order.customer
        ? {
            ...order.customer,
            phoneNumber: maskPhone(order.customer.phoneNumber),
            address: order.customer.address ? "Delivery address on file" : null,
          }
        : order.customer,
    };
  }

  /**
   * Notify merchants via push alert when a shopper starts checkout and hasn't paid after 30 minutes.
   */
  static async notifyAbandonedCheckouts() {
    const now = Date.now();
    const thirtyMinsAgo = new Date(now - 30 * 60 * 1000);
    const twentyFourHoursAgo = new Date(now - 24 * 60 * 60 * 1000);

    const pendingOrders = await prisma.order.findMany({
      where: {
        paymentStatus: "UNPAID",
        orderStatus: "PENDING",
        abandonedNotifiedAt: null,
        createdAt: {
          lte: thirtyMinsAgo,
          gte: twentyFourHoursAgo,
        },
      },
      include: {
        customer: { select: { fullName: true, phoneNumber: true } },
        items: { select: { productTitle: true, quantity: true }, take: 2 },
      },
      take: 50,
    });

    for (const order of pendingOrders) {
      const claimed = await prisma.order.updateMany({
        where: { id: order.id, abandonedNotifiedAt: null, paymentStatus: "UNPAID" },
        data: { abandonedNotifiedAt: new Date() },
      });
      if (claimed.count === 0) continue;

      const totalFmt = getOrderBaseAmount(order).toLocaleString("en-NG");
      const firstItem = order.items[0]
        ? `${order.items[0].productTitle}${order.items[0].quantity > 1 ? ` (x${order.items[0].quantity})` : ""}`
        : "items in cart";
      const extra = order.items.length > 1 ? " & more" : "";

      PushService.sendStorePush(order.storeId, {
        title: `Unpaid Checkout — ₦${totalFmt}`,
        body: `${order.customer?.fullName || "A shopper"} didn't finish paying for ${firstItem}${extra}. Tap to follow up.`,
        url: "/dashboard/orders?tab=unpaid",
      }).catch(() => {});
    }
  }
}
