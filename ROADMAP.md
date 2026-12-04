# Kredibly II — System Architecture & Live Roadmap

> **Current Status:** Production Live (`https://www.usekredibly.com` · `https://<slug>.kredibly.shop` · `https://api.usekredibly.com`)  
> **Last Audited:** December 2026

---

## Platform Architecture Overview

```text
  ┌───────────────┐
  │    STAGE 1    │  Bedrock, PostgreSQL & Express/Next.js Monorepo           [✅ LIVE]
  └───────┬───────┘
          ▼
  ┌───────────────┐
  │    STAGE 2    │  Merchant Auth, Email Verification & Multi-Tenant Stores  [✅ LIVE]
  └───────┬───────┘
          ▼
  ┌───────────────┐
  │    STAGE 3    │  Product Catalog, Variants & WebP Image Pipeline          [✅ LIVE]
  └───────┬───────┘
          ▼
  ┌───────────────┐
  │    STAGE 4    │  Public SSR Storefronts, SEO, OpenGraph & Shopper Auth    [✅ LIVE]
  └───────┬───────┘
          ▼
  ┌───────────────┐
  │    STAGE 5    │  Checkout Engine, Paystack Gateway & Idempotent Webhooks  [✅ LIVE]
  └───────┬───────┘
          ▼
  ┌───────────────┐
  │    STAGE 6    │  Fulfillment, Wallets, Smart Bank Lock & 8 AM Payouts     [✅ LIVE]
  └───────┬───────┘
          ▼
  ┌───────────────┐
  │    STAGE 7    │  Web Push PWA, Transactional Emails & WhatsApp Loops      [✅ LIVE]
  └───────┬───────┘
          ▼
  ┌───────────────┐
  │    STAGE 8    │  4-Tier Billing, Kredibly HQ (/admin) & Live Deployment   [✅ LIVE]
  └───────┬───────┘
          ▼
  ┌───────────────┐
  │    STAGE 9    │  Security Hardening, Plain-English UX & Audit Pass        [✅ LIVE]
  └───────┬───────┘
          ▼
  ┌───────────────┐
  │   STAGE 10    │  Next Growth Milestones (Dual Gateway, Custom Domains...) [🧭 NEXT]
  └───────────────┘
```

---

## Execution Progress Tracker

| Stage | Milestone | Status | Delivered in Production |
| :---: | :--- | :---: | :--- |
| **1** | Bedrock & Foundational Scaffolding | ✅ **Complete** | Express + TypeScript API, Next.js 14 App Router, PostgreSQL + Prisma schema, `/api/health` |
| **2** | Merchant Auth & Multi-Tenancy | ✅ **Complete** | Register/login, 6-digit email verification, disposable-email blocker, password reset, slug reservation, auto-wallet provisioning |
| **3** | Catalog, Variants & WebP Pipeline | ✅ **Complete** | Product/variant CRUD, stock tracking, client WebP compression, magic-byte upload validation, daily orphan image cleanup |
| **4** | SSR Storefronts, SEO & Shopper Accounts | ✅ **Complete** | `*.kredibly.shop` storefronts, OpenGraph cards, `/[storeSlug]/about`, optional shopper accounts (`/account`), `sitemap.xml`, `llms.txt`, SEO landing pages & blog |
| **5** | Checkout & Payment Gateway Adapter | ✅ **Complete** | 2-step checkout drawer, dynamic `PaymentGateway` (`Paystack` active primary + `Nomba` standby), Bank Transfer/Card/OPay, buyer fee pass-through, exact-amount/currency webhook verification |
| **6** | Orders, Wallets & Automated Payouts | ✅ **Complete** | Terminal-locked order fulfillment (`DELIVERED`/`CANCELLED`) with stock restore, OTP withdrawals (min ₦110 gross / ₦100 net), daily 8:00 AM WAT automatic bank payouts, Smart Name-Match 24h bank lock, NIN/BVN KYC |
| **7** | Notifications, Delivery & Promos | ✅ **Complete** | Separate `/dashboard/delivery` & `/dashboard/promos` tabs, Resend HTML emails, high-urgency PWA Web Push (`sw.js`) for merchants & HQ, WhatsApp post-payment order loop |
| **8** | 4-Tier Subscriptions, HQ & Live Deploy | ✅ **Complete** | `Starter`, `Starter Plus`, `Deluxe (Pro)`, `Ultimate (Scale)` billing (Wallet & Paystack), expiry reminders & grace period, Kredibly HQ (`/admin`) with Paystack reconciliation & simplified plan editor, Vercel + VPS PM2 CI/CD |
| **9** | Security Hardening & UX Polish | ✅ **Complete** | Server-side bank resolution, webhook amount/currency guards, JSON-LD XSS escaping, rate limits on all auth/OTP routes, production `JWT_SECRET` guard, suspended-store checkout block, plain-English payout & homepage copy |
| **10** | Scale & Ecosystem Expansion | 🧭 **Planned** | Nomba DVA reinstatement (dual-channel routing), automated custom domain SSL, WhatsApp Cloud API automated alerts, abandoned-cart recovery |

---

## Completed Production Stages (Detailed Record)

### Stage 1–3: Core Platform, Auth & Product Engine (Complete)
* **Backend (`/Backend`):** Express + TypeScript API running on Ubuntu VPS behind Nginx & PM2 (`https://api.usekredibly.com`), backed by PostgreSQL + Prisma ORM.
* **Merchant Auth:** JWT authentication, `bcryptjs` password hashing, 6-digit email verification codes, password reset tokens (SHA-256 hashed, 1-hour expiry), disposable email blocking, and strict `storeId` tenant scoping across all merchant endpoints.
* **Catalog & Media:** Product & variant CRUD with tier-based limits (`10 / 50 / 200 / 2,000` products; `2 / 2 / 3 / 5` images per product), client-side WebP compression, server-side magic-byte validation (`JPEG`/`PNG`/`WebP` only), and a daily `CleanupService` sweep removing unreferenced upload files.

### Stage 4: Public SSR Storefronts, SEO & Shopper Accounts (Complete)
* **Subdomain & Path Routing:** Storefronts served live on `https://<slug>.kredibly.shop` (via Next.js middleware) with dynamic OpenGraph preview cards, `Home · Categories · More · About`, `/[storeSlug]/products`, `/[storeSlug]/p/[productSlug]`, and `/[storeSlug]/about`.
* **Shopper Accounts:** Optional customer registration/login per store (`/[storeSlug]/account`) with 6-digit email verification, OTP-protected profile edits, saved delivery address, and paid order history.
* **Search & AI Discovery:** Clean meta descriptions, `WebSite` / `Organization` / `Product` JSON-LD (with `<` escaped as `\u003c`), dynamic `sitemap.xml`, `robots.txt`, `/llms.txt`, blog articles, and comparison landing pages.

### Stage 5–6: Checkout, Paystack Gateway, Fulfillment & Payouts (Complete)
* **Gateway Adapter (`PaymentGateway`):** Active **Paystack** integration supporting dynamic 1-hour bank transfer accounts (`Paystack-Titan`), Card, USSD, and OPay — with **Nomba** retained on standby behind `PAYMENT_PROVIDER`.
* **Pricing & Fee Split:**
  * Buyers cover Paystack's grossed-up processing fee by default (`1.5%` under ₦2,500; `1.5% + ₦100` capped at ₦2,000 above).
  * **Paid plans (`Starter Plus`, `Deluxe Pro`, `Ultimate`):** `0%` Kredibly commission — merchants receive 100% of product + shipping revenue.
  * **Free plan (`Starter`):** `1.5%` Kredibly sales fee.
* **Order Fulfillment:** Status progression (`PAID → PROCESSING → SHIPPED → DELIVERED / CANCELLED`) with terminal locks on `DELIVERED` and `CANCELLED`, atomic stock restoration on cancellation, and automatic buyer status emails.
* **Wallets & Daily 8:00 AM Payouts:**
  * New Paystack sales land in `Pending Payout (Next Day)` until Paystack's morning settlement clears.
  * At **8:00 AM WAT (`07:00 UTC`)**, `WalletService.processAutoT1Settlements()` verifies live Paystack balance, releases cleared funds, and automatically transfers balances `≥ ₦110` (`₦100` net after ₦10 transfer fee) to the merchant's verified bank.
  * Instant manual withdrawals (`≥ ₦110`) require a 6-digit email OTP and debit balances atomically.
  * **Smart Name-Match Bank Lock:** Bank account changes verify a 6-digit email OTP and re-resolve `(accountNumber, bankCode)` server-side. Matching owner/KYC names stay unlocked immediately; non-matching names trigger a 24-hour review hold + email & HQ push alert.

### Stage 7–8: Notifications, Subscriptions, Kredibly HQ & Deployment (Complete)
* **Separate Merchant Tabs:** Dedicated **Delivery** (`/dashboard/delivery`) and **Promos & Offers** (`/dashboard/promos`) pages.
* **Web Push PWA & Emails:** Service worker (`sw.js`) with high-urgency push alerts for new paid orders, withdrawals, daily 8:00 AM payouts, KYC decisions, and HQ events, paired with Resend transactional emails in plain everyday language.
* **4-Tier Subscriptions (`/dashboard/billing`):** Upgrade via Wallet or Paystack Checkout with automated renewal reminders (7d, 3d, 1d), 3-day grace period, and automatic Starter downgrade on expiry.
* **Kredibly HQ (`/admin`):** Platform overview (`Total Sales`, Starter `Fee Revenue`, stores, orders), **Payouts & Financial Ledger** with live Paystack balance vs. merchant owed funds and `Kredibly Profit (Available)`, 4-tier store management, KYC review queue, and a simplified **Plan Pricing & Limits** modal editor.
* **CI/CD Production Pipeline:** Frontend auto-deploys on Vercel from `main`; Backend auto-deploys to the Ubuntu VPS via `.github/workflows/deploy-backend.yml` (`git pull`, `npm run build`, `pm2 restart kredibly-II`).

### Stage 9: Security Hardening & UX Audit (Complete)
* Server-side bank resolution inside `updateBankDetails` (blocks client `accountName` spoofing).
* Exact expected amount & `NGN` currency validation on both Paystack and Nomba webhooks.
* `\u003c` escaping on all JSON-LD `<script>` tags to prevent stored XSS.
* Rate limiting across all auth, OTP, wallet, shopper profile, and checkout routes.
* Production fail-fast `JWT_SECRET` check, `decoded.storeId` ownership check, active-store enforcement on checkout/promos, registered-shopper profile protection, Super Admin deletion guard, masked PII on public receipts, and `/auth/me` verification before rendering Dashboard/HQ shells.

---

## Stage 10: Next Growth Milestones (Planned)

1. **Dual-Channel Payment Routing (Nomba DVA Restoration):** Re-enable Nomba checkout-only DVA alongside Paystack once Akinbyte's e-commerce compliance clarification is approved, allowing lower-cost instant transfer collection and failover.
2. **Automated Custom Domain Provisioning:** Self-serve `.com.ng` / `.com` DNS verification and automatic SSL routing for Ultimate (Scale) merchants.
3. **WhatsApp Business Cloud API Integration:** Optional automated WhatsApp order confirmations and shipping updates directly from Kredibly's verified business number.
4. **Merchant Growth & Retention Tools:** Abandoned-cart reminders, basic storefront conversion analytics, and bulk product import (CSV).
