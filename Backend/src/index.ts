import express from "express";
import cors from "cors";
import helmet from "helmet";
import path from "path";
import { ENV } from "./config/env";
import apiRoutes from "./routes";
import { errorHandler } from "./middleware/errorHandler";
import { WalletService } from "./services/wallet.service";
import { SubscriptionService } from "./services/subscription.service";
import { CleanupService } from "./services/cleanup.service";
import { PushService } from "./services/push.service";
import { OrderService } from "./services/order.service";

const app = express();
app.set("trust proxy", 1);

// Security & Parsing Middleware
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(
  cors({
    origin: [
      ENV.FRONTEND_URL,
      "https://usekredibly.com",
      "https://www.usekredibly.com",
      "https://kredibly.shop",
      "https://www.kredibly.shop",
      /^https:\/\/[a-z0-9-]+\.kredibly\.shop$/,
      "http://localhost:3000",
      "http://localhost:3001",
    ],
    credentials: true,
  })
);
app.use(
  express.json({
    limit: "10mb",
    verify: (req: express.Request & { rawBody?: Buffer }, _res, buf) => {
      req.rawBody = buf;
    },
  })
);
app.use(express.urlencoded({ extended: true, limit: "10mb" }));

// Static file serving for uploads (with nosniff header)
app.use(
  "/uploads",
  express.static(path.resolve(ENV.UPLOAD_DIR), {
    setHeaders: (res) => {
      res.setHeader("X-Content-Type-Options", "nosniff");
    },
  })
);

// API Routes aggregator
app.use("/api", apiRoutes);

// Centralized error handling
app.use(errorHandler);

// Schedule daily T+1 auto-settlement at 8:00 AM WAT (UTC+1 = 07:00 UTC)
function scheduleDailyAutoT1() {
  const scheduleNext = () => {
    const now = new Date();
    // 07:00 UTC = 8:00 AM WAT (runs after Paystack's early-morning T+1 settlement batch clears)
    const nextRun = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 7, 0, 0, 0)
    );
    if (nextRun.getTime() <= now.getTime()) {
      nextRun.setUTCDate(nextRun.getUTCDate() + 1);
    }
    const delayMs = nextRun.getTime() - now.getTime();
    setTimeout(async () => {
      let settledT1Count = 0;
      try {
        const res = await WalletService.processAutoT1Settlements();
        settledT1Count = res?.settledCount || 0;
      } catch (err) {
        console.error("[Auto T+1] Scheduled run failed:", err);
      }
      try {
        await PushService.sendDailyAdminSummary(settledT1Count);
      } catch (err) {
        console.error("[Admin Summary] Daily push failed:", err);
      }
      try {
        await SubscriptionService.processSubscriptionLifecycle();
      } catch (err) {
        console.error("[Subscriptions] Lifecycle check failed:", err);
      }
      try {
        await CleanupService.cleanupOrphanUploads();
      } catch (err) {
        console.error("[Cleanup] Orphan upload sweep failed:", err);
      }
      scheduleNext();
    }, delayMs);
  };

  // Automatic 11:00 AM WAT (10:00 UTC) retry sweep if Paystack settled after 8:00 AM
  const scheduleRetrySweep = () => {
    const now = new Date();
    const nextRetry = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 10, 0, 0, 0)
    );
    if (nextRetry.getTime() <= now.getTime()) {
      nextRetry.setUTCDate(nextRetry.getUTCDate() + 1);
    }
    setTimeout(async () => {
      try {
        await WalletService.processAutoT1Settlements({ isRetrySweep: true });
      } catch (err) {
        console.error("[Auto T+1] 11:00 AM retry sweep failed:", err);
      }
      scheduleRetrySweep();
    }, nextRetry.getTime() - now.getTime());
  };

  scheduleNext();
  scheduleRetrySweep();

  // Check for abandoned unpaid checkouts (30+ mins old) every 10 minutes
  setInterval(async () => {
    try {
      await OrderService.notifyAbandonedCheckouts();
    } catch (err) {
      console.error("[Abandoned Checkout] Notification sweep failed:", err);
    }
  }, 10 * 60 * 1000);
}

// Server listener
const PORT = ENV.PORT;
app.listen(PORT, () => {
  console.log(`===============================================`);
  console.log(`🚀 Kredibly II API running on port ${PORT}`);
  console.log(`🌍 Environment: ${ENV.NODE_ENV}`);
  console.log(`🏥 Healthcheck: http://localhost:${PORT}/api/health`);
  console.log(`===============================================`);
  scheduleDailyAutoT1();
});

export default app;
