import { Prisma } from "@prisma/client";
import { Router, Request, Response, NextFunction } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth";
import { prisma } from "../config/db";
import { AppError } from "../middleware/errorHandler";
import { PushService } from "../services/push.service";
import { assertValidPushEndpoint } from "../utils/pushValidation";
import { SubscriptionService } from "../services/subscription.service";
import {
  optionalValidDateSchema,
  phoneNumberSchema,
} from "../validators/common";

const router = Router();
router.use(requireAuth);

const socialLinksSchema = z
  .object({
    instagram: z.string().max(120).optional().nullable(),
    tiktok: z.string().max(120).optional().nullable(),
    facebook: z.string().max(160).optional().nullable(),
    twitter: z.string().max(120).optional().nullable(),
  })
  .optional()
  .nullable();

const shippingConfigSchema = z
  .object({
    defaultFee: z.coerce.number().finite().min(0).default(0),
    freeDeliveryEnabled: z.boolean().default(false),
    freeDeliveryScope: z.enum(["ALL", "SELECTED"]).default("ALL"),
    freeDeliveryStates: z.array(z.string().trim().min(2)).default([]),
    freeDeliveryMinOrder: z.coerce.number().finite().min(0).optional().nullable(),
    stateRates: z.record(z.string().trim().min(2), z.coerce.number().finite().min(0)).default({}),
    offerBannerEnabled: z.boolean().optional().default(false),
    offerBannerText: z.string().trim().max(120).optional().nullable(),
    offerBannerExpiresAt: optionalValidDateSchema,
  })
  .refine(
    (cfg) => !cfg.offerBannerEnabled || Boolean(cfg.offerBannerText?.trim()),
    {
      message: "Enter announcement text before enabling the storefront banner",
      path: ["offerBannerText"],
    }
  )
  .optional()
  .nullable();

const storeSettingsSchema = z.object({
  name: z.string().trim().min(2, "Store name must be at least 2 characters").max(80).optional(),
  description: z.string().trim().max(500, "Description must be under 500 characters").optional().nullable(),
  aboutText: z.string().trim().max(3000, "About section must be under 3000 characters").optional().nullable(),
  whatsappNumber: phoneNumberSchema.optional(),
  contactPhone: phoneNumberSchema.or(z.literal("")).optional().nullable(),
  contactEmail: z.string().trim().email("Enter a valid support email").or(z.literal("")).optional().nullable(),
  address: z.string().trim().max(250).optional().nullable(),
  socialLinks: socialLinksSchema,
  logoUrl: z.string().optional().nullable(),
  bannerUrl: z.string().optional().nullable(),
  themeColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/, "Invalid hex color").optional(),
  passFeeToCustomer: z.boolean().optional(),
  allowSearchIndexing: z.boolean().optional(),
  shippingConfig: shippingConfigSchema,
});

const settingsSelect = {
  id: true,
  name: true,
  slug: true,
  description: true,
  aboutText: true,
  whatsappNumber: true,
  contactPhone: true,
  contactEmail: true,
  address: true,
  socialLinks: true,
  logoUrl: true,
  bannerUrl: true,
  themeColor: true,
  currency: true,
  subscriptionTier: true,
  passFeeToCustomer: true,
  allowSearchIndexing: true,
  shippingConfig: true,
} as const;

/**
 * GET /api/store/settings
 */
router.get("/settings", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const storeId = req.storeId!;
    const [store, activeProductsCount] = await Promise.all([
      prisma.store.findUnique({
        where: { id: storeId },
        select: settingsSelect,
      }),
      prisma.product.count({
        where: { storeId, isActive: true },
      }),
    ]);

    if (!store) {
      throw new AppError("Store not found", 404);
    }

    return res.status(200).json({
      success: true,
      data: {
        ...store,
        activeProductsCount,
      },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/store/settings
 */
router.put("/settings", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const storeId = req.storeId!;
    const validated = storeSettingsSchema.parse(req.body);

    const existingStore = await prisma.store.findUnique({
      where: { id: storeId },
      select: { subscriptionTier: true },
    });

    if (!existingStore) {
      throw new AppError("Store not found", 404);
    }

    const canPassFee = existingStore.subscriptionTier !== "STARTER";

    const updated = await prisma.store.update({
      where: { id: storeId },
      data: {
        ...(validated.name !== undefined ? { name: validated.name.trim() } : {}),
        ...(validated.description !== undefined ? { description: validated.description?.trim() || null } : {}),
        ...(validated.aboutText !== undefined ? { aboutText: validated.aboutText?.trim() || null } : {}),
        ...(validated.whatsappNumber !== undefined ? { whatsappNumber: validated.whatsappNumber.trim() } : {}),
        ...(validated.contactPhone !== undefined ? { contactPhone: validated.contactPhone?.trim() || null } : {}),
        ...(validated.contactEmail !== undefined ? { contactEmail: validated.contactEmail?.trim() || null } : {}),
        ...(validated.address !== undefined ? { address: validated.address?.trim() || null } : {}),
        ...(validated.socialLinks !== undefined
          ? {
              socialLinks: validated.socialLinks
                ? {
                    instagram: validated.socialLinks.instagram?.trim() || undefined,
                    tiktok: validated.socialLinks.tiktok?.trim() || undefined,
                    facebook: validated.socialLinks.facebook?.trim() || undefined,
                    twitter: validated.socialLinks.twitter?.trim() || undefined,
                  }
                : Prisma.JsonNull,
            }
          : {}),
        ...(validated.logoUrl !== undefined ? { logoUrl: validated.logoUrl || null } : {}),
        ...(validated.bannerUrl !== undefined ? { bannerUrl: validated.bannerUrl || null } : {}),
        ...(validated.themeColor !== undefined ? { themeColor: validated.themeColor } : {}),
        ...(canPassFee && validated.passFeeToCustomer !== undefined
          ? { passFeeToCustomer: validated.passFeeToCustomer }
          : {}),
        ...(validated.allowSearchIndexing !== undefined
          ? { allowSearchIndexing: validated.allowSearchIndexing }
          : {}),
        ...(validated.shippingConfig !== undefined
          ? {
              shippingConfig: validated.shippingConfig
                ? validated.shippingConfig
                : Prisma.JsonNull,
            }
          : {}),
      },
      select: settingsSelect,
    });

    return res.status(200).json({
      success: true,
      message: "Store settings updated successfully",
      data: updated,
    });
  } catch (error) {
    next(error);
  }
});

// ==================== PROMO CODE MANAGEMENT ====================

const promoCodeSchema = z.object({
  code: z
    .string()
    .trim()
    .min(3, "Promo code must be at least 3 characters")
    .max(30, "Promo code must be under 30 characters")
    .regex(/^[A-Za-z0-9_-]+$/, "Use only letters, numbers, - or _"),
  discountType: z.enum(["PERCENTAGE", "FIXED"]),
  discountValue: z.coerce.number().finite().positive("Discount value must be greater than 0"),
  minOrderAmount: z.coerce.number().finite().min(0).optional().nullable(),
  maxUses: z.coerce.number().int().min(1).optional().nullable(),
  expiresAt: optionalValidDateSchema,
});

router.get("/promos", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const promos = await prisma.promoCode.findMany({
      where: { storeId: req.storeId! },
      orderBy: { createdAt: "desc" },
    });
    return res.status(200).json({ success: true, data: promos });
  } catch (error) {
    next(error);
  }
});

router.post("/promos", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const store = await prisma.store.findUnique({
      where: { id: req.storeId! },
      select: { subscriptionTier: true },
    });
    if (!store) throw new AppError("Store not found", 404);

    const plan = await SubscriptionService.getPlanForTier(store.subscriptionTier);
    if (!plan.allowPromoCodes) {
      throw new AppError(
        "Discount & promo codes are available on Deluxe (Pro) and Ultimate plans. Upgrade in Billing & Plans.",
        403
      );
    }

    const data = promoCodeSchema.parse(req.body);
    if (data.discountType === "PERCENTAGE" && data.discountValue > 100) {
      throw new AppError("Percentage discount cannot exceed 100%", 400);
    }

    const cleanCode = data.code.toUpperCase();
    const existing = await prisma.promoCode.findUnique({
      where: { storeId_code: { storeId: req.storeId!, code: cleanCode } },
    });
    if (existing) {
      throw new AppError(`Promo code '${cleanCode}' already exists`, 400);
    }

    const promo = await prisma.promoCode.create({
      data: {
        storeId: req.storeId!,
        code: cleanCode,
        discountType: data.discountType,
        discountValue: data.discountValue,
        minOrderAmount: data.minOrderAmount || null,
        maxUses: data.maxUses || null,
        expiresAt: data.expiresAt ? new Date(data.expiresAt) : null,
      },
    });

    return res.status(201).json({
      success: true,
      message: "Promo code created",
      data: promo,
    });
  } catch (error) {
    next(error);
  }
});

router.patch("/promos/:id", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { isActive } = z.object({ isActive: z.boolean() }).parse(req.body);
    const existing = await prisma.promoCode.findFirst({
      where: { id: req.params.id, storeId: req.storeId! },
    });
    if (!existing) {
      throw new AppError("Promo code not found", 404);
    }

    const updated = await prisma.promoCode.update({
      where: { id: existing.id },
      data: { isActive },
    });
    return res.status(200).json({ success: true, data: updated });
  } catch (error) {
    next(error);
  }
});

router.delete("/promos/:id", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const existing = await prisma.promoCode.findFirst({
      where: { id: req.params.id, storeId: req.storeId! },
    });
    if (!existing) {
      throw new AppError("Promo code not found", 404);
    }

    await prisma.promoCode.delete({ where: { id: existing.id } });
    return res.status(200).json({ success: true, message: "Promo code deleted" });
  } catch (error) {
    next(error);
  }
});

// ==================== WEB PUSH SUBSCRIPTIONS ====================

router.post("/push-subscribe", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = z
      .object({
        endpoint: z.string().url(),
        keys: z.object({
          p256dh: z.string().min(1),
          auth: z.string().min(1),
        }),
      })
      .parse(req.body);

    assertValidPushEndpoint(body.endpoint);

    await prisma.pushSubscription.upsert({
      where: { endpoint: body.endpoint },
      update: {
        storeId: req.storeId!,
        p256dh: body.keys.p256dh,
        auth: body.keys.auth,
      },
      create: {
        storeId: req.storeId!,
        endpoint: body.endpoint,
        p256dh: body.keys.p256dh,
        auth: body.keys.auth,
      },
    });

    return res.status(201).json({ success: true });
  } catch (error) {
    next(error);
  }
});

router.post("/push-test", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const store = await prisma.store.findUnique({
      where: { id: req.storeId! },
      select: { name: true },
    });
    await PushService.sendStorePush(req.storeId!, {
      title: "Store Alerts Active!",
      body: `${store?.name || "Your store"} · You will get instant alerts here for paid orders, payouts, and plan updates.`,
      url: "/dashboard/orders",
    });
    return res.status(200).json({ success: true, message: "Test notification sent" });
  } catch (error) {
    next(error);
  }
});

router.get("/analytics", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const storeId = req.storeId!;
    const days = Number(req.query.days) === 30 ? 30 : 7;

    const now = Date.now();
    const sinceDate = new Date(now - days * 24 * 60 * 60 * 1000);
    const watSinceStr = new Date(sinceDate.getTime() + 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);

    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);

    const [
      metricsAgg,
      paidOrdersCount,
      unpaidCheckoutsCount,
      paidOrderItems,
      topViewedProducts,
      starterFeeAgg,
      storeMeta,
    ] = await Promise.all([
      prisma.storeDailyMetric.aggregate({
        where: { storeId, date: { gte: watSinceStr } },
        _sum: { storeViews: true, productViews: true, checkoutStarts: true },
      }),
      prisma.order.count({
        where: { storeId, paymentStatus: "PAID", createdAt: { gte: sinceDate } },
      }),
      prisma.order.count({
        where: {
          storeId,
          paymentStatus: "UNPAID",
          orderStatus: "PENDING",
          createdAt: { gte: new Date(now - 48 * 60 * 60 * 1000) },
        },
      }),
      prisma.orderItem.findMany({
        where: {
          order: { storeId, paymentStatus: "PAID", createdAt: { gte: sinceDate } },
        },
        select: {
          productId: true,
          productTitle: true,
          quantity: true,
          subtotal: true,
          product: { select: { images: true, slug: true, viewCount: true } },
        },
      }),
      prisma.product.findMany({
        where: { storeId, isActive: true },
        orderBy: [{ viewCount: "desc" }, { createdAt: "desc" }],
        take: 5,
        select: {
          id: true,
          title: true,
          slug: true,
          images: true,
          basePrice: true,
          viewCount: true,
        },
      }),
      prisma.transaction.aggregate({
        where: {
          wallet: { storeId },
          type: "SALE",
          status: "COMPLETED",
          createdAt: { gte: monthStart },
        },
        _sum: { platformFee: true },
      }),
      prisma.store.findUnique({
        where: { id: storeId },
        select: { subscriptionTier: true },
      }),
    ]);

    const boughtMap = new Map<
      string,
      {
        productId: string;
        title: string;
        slug: string;
        image: string | null;
        unitsSold: number;
        revenue: number;
        views: number;
      }
    >();

    for (const item of paidOrderItems) {
      const existing = boughtMap.get(item.productId) || {
        productId: item.productId,
        title: item.productTitle,
        slug: item.product?.slug || "",
        image: item.product?.images?.[0] || null,
        unitsSold: 0,
        revenue: 0,
        views: item.product?.viewCount || 0,
      };
      existing.unitsSold += item.quantity;
      existing.revenue += Number(item.subtotal || 0);
      boughtMap.set(item.productId, existing);
    }

    const topBought = Array.from(boughtMap.values())
      .sort((a, b) => b.unitsSold - a.unitsSold || b.revenue - a.revenue)
      .slice(0, 5);

    const topViewed = topViewedProducts
      .filter((p) => p.viewCount > 0)
      .map((p) => ({
        productId: p.id,
        title: p.title,
        slug: p.slug,
        image: p.images?.[0] || null,
        price: Number(p.basePrice),
        views: p.viewCount,
        unitsSold: boughtMap.get(p.id)?.unitsSold || 0,
      }));

    const storeViews = metricsAgg._sum.storeViews || 0;
    const productViews = metricsAgg._sum.productViews || 0;
    const checkoutStarts = metricsAgg._sum.checkoutStarts || 0;
    const conversionRate =
      storeViews > 0
        ? Math.min(100, Math.round((paidOrdersCount / storeViews) * 1000) / 10)
        : 0;

    return res.status(200).json({
      success: true,
      data: {
        days,
        storeViews,
        productViews,
        checkoutStarts,
        paidOrders: paidOrdersCount,
        unpaidCheckoutsCount,
        conversionRate,
        topBought,
        topViewed,
        starterFeesPaidThisMonth:
          storeMeta?.subscriptionTier === "STARTER"
            ? Math.round(Number(starterFeeAgg._sum.platformFee || 0) * 100) / 100
            : 0,
      },
    });
  } catch (error) {
    next(error);
  }
});

router.delete("/push-subscribe", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { endpoint } = z.object({ endpoint: z.string().url() }).parse(req.body);
    await prisma.pushSubscription.deleteMany({
      where: { endpoint, storeId: req.storeId! },
    });
    return res.status(200).json({ success: true });
  } catch (error) {
    next(error);
  }
});

export default router;
