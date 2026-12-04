# Kredibly — Product Requirements Document (PRD)

> **Product Status:** Production Live (`https://www.usekredibly.com` · `https://<slug>.kredibly.shop` · `https://api.usekredibly.com`)  
> **Company:** Akinbyte Technologies Limited  
> **Last Updated:** December 2026

---

## 1. Executive Summary & Vision

**Kredibly** is a fast, mobile-first online storefront builder built specifically for social media sellers (Instagram, WhatsApp, and TikTok merchants) and independent brands in Nigeria.

Any merchant can launch a verified online store (`yourbrand.kredibly.shop`) in under 2 minutes, upload products with variants and delivery rates, accept instant bank transfers, cards, USSD, and OPay via Paystack, and receive **automatic daily 8:00 AM bank payouts** or **instant withdrawals** directly to any Nigerian commercial or microfinance bank.

### Problems Solved
1. **Manual DM Friction & Fake Transfer Alerts:** Social sellers waste hours answering *"How much?"* in DMs and verifying fake transfer screenshots. Kredibly automates product browsing, delivery calculation, payment confirmation, and order receipts.
2. **Expensive Foreign Tools & Rigid Billing:** Global platforms charge in USD ($39+/mo) and feel overwhelming. Kredibly offers simple Naira plans starting at **₦0/month**, with the option to upgrade from either **Paystack Checkout** or the merchant's **Kredibly Wallet**.
3. **Slow Storefronts & Broken Social Previews:** Kredibly storefronts are server-rendered with Next.js 14, client-compressed WebP images, and rich OpenGraph cards so shared WhatsApp/Instagram links display product images and Naira prices immediately.

---

## 2. Business & Monetization Model

### 4-Tier Pricing Architecture (`/dashboard/billing`)

| Tier | Monthly | Annual | Product Limit | Photos / Product | Kredibly Sales Fee | Key Features |
| :--- | :--- | :--- | :---: | :---: | :---: | :--- |
| **Starter (Free)** | **₦0** | **₦0** | 10 | 2 | **1.5%** | `brand.kredibly.shop`, instant bank transfer & card checkout (buyer covers Paystack fee), daily 8:00 AM auto-payouts & instant withdrawals, PWA push & email alerts |
| **Starter Plus** | **₦5,000** | **₦50,000** | 50 | 2 | **0%** | Everything in Starter + **0% Kredibly sales fee**, choose whether buyer covers checkout fee, customer directory |
| **Deluxe (Pro)** | **₦10,000** | **₦100,000** | 200 | 3 | **0%** | Everything in Starter Plus + promo codes, storefront offer banner, unlimited variants |
| **Ultimate (Scale)** | **₦20,000** | **₦200,000** | 2,000 | 5 | **0%** | Everything in Deluxe + custom domain support (free `.com.ng` on annual), priority support & assisted store setup |

### Billing & Lifecycle Rules
1. **Dual Upgrade Methods:** Merchants can upgrade or renew monthly/annually (2 months free on annual) via **Paystack Checkout** or directly from their **Kredibly Wallet** `availableBalance`.
2. **Checkout Fee Handling:**
   * Buyers cover Paystack's grossed-up processing fee (`1.5%` under ₦2,500; `1.5% + ₦100` capped at ₦2,000 above) by default across all plans (`passFeeToCustomer: true`).
   * Paid-tier merchants keep **100%** of product + shipping revenue; Starter merchants pay only **1.5%** to Kredibly.
3. **Automated Lifecycle & Grace Period:** Daily 8:00 AM WAT cron dispatches Email + Web Push renewal reminders (**7 days**, **3 days**, and **1 day** before expiry), grants a **3-day grace period**, and safely downgrades expired stores back to `STARTER` without deleting existing products.

---

## 3. URL, Multi-Tenancy & SEO Architecture

* **Marketing & App Platform:** `https://www.usekredibly.com` (Landing page, `/login`, `/register`, `/dashboard/*`, `/admin/*`, SEO guides & blog).
* **Live Merchant Subdomains:** `https://<storeSlug>.kredibly.shop` rewritten seamlessly via Next.js middleware to `/[storeSlug]`, `/[storeSlug]/products`, `/[storeSlug]/p/[productSlug]`, `/[storeSlug]/about`, `/[storeSlug]/account`, and `/[storeSlug]/orders/[orderNumber]`.
* **Search & AI Discovery:** Clean 151-character site description, dynamic `sitemap.xml`, `robots.txt`, `/llms.txt`, and XSS-safe (`\u003c`-escaped) `WebSite`, `Organization`, `OnlineStore`, and `Product` JSON-LD schemas.

---

## 4. Production Technical Architecture

```text
                [ Shopper / Merchant / HQ Browser (PWA) ]
                                  │
           ┌──────────────────────┴──────────────────────┐
           ▼                                             ▼
  [ Vercel Edge (Next.js 14) ]               [ Ubuntu VPS (Nginx + PM2) ]
  usekredibly.com & *.kredibly.shop          api.usekredibly.com (Express TS)
                                               ├─ PostgreSQL + Prisma ORM
                                               ├─ Local SSD Media (/uploads)
                                               ├─ Daily 8 AM WAT Scheduler
                                               └─ GitHub Actions Auto-Deploy
```

* **Frontend:** Next.js 14 (App Router), TypeScript, Tailwind CSS, Radix UI, Lucide Icons, Zustand, Service Worker (`sw.js`) & `site.webmanifest`.
* **Backend:** Node.js, Express, TypeScript, Prisma ORM, PostgreSQL, Zod validation, `bcryptjs`, JWT, Helmet, and in-memory IP rate limiting.
* **Payment Gateway Adapter (`PaymentGateway`):**
  * **Paystack (Active Primary):** Dynamic 1-hour bank transfer accounts (`Paystack-Titan`), Card/USSD/OPay checkout, bank account resolution, live balance reconciliation, and NGN bank transfers.
  * **Nomba (Standby Adapter):** Retained behind `PAYMENT_PROVIDER` for future dual-channel routing.
* **Identity, Email & Push:** Dojah / Prembly NIN & BVN KYC verification, Resend transactional emails, and VAPID Web Push notifications for both merchants and Kredibly HQ.
* **Zero-Cost Media Storage:** Client-side WebP compression (`<100KB`, max 1080px), server-side magic-byte validation (`JPEG`/`PNG`/`WebP` only), and daily automated orphan image cleanup (`CleanupService`).

---

## 5. Core Data Model (`Backend/prisma/schema.prisma`)

* **Enums:** `Role` (`MERCHANT`, `ADMIN`, `STAFF`), `SubscriptionTier` (`STARTER`, `STARTER_PLUS`, `PRO`, `BUSINESS`), `OrderStatus` (`PENDING`, `PAID`, `PROCESSING`, `SHIPPED`, `DELIVERED`, `CANCELLED`), `PaymentStatus` (`UNPAID`, `PAID`, `REFUNDED`, `FAILED`), `PromoDiscountType` (`PERCENTAGE`, `FIXED`).
* **Core Models (13):**
  1. `User` — Merchant/Admin accounts, email verification & password reset hashes.
  2. `Store` — Storefront branding, slug, active flag, subscription tier/end, `passFeeToCustomer`, `shippingConfig`, offer banner, KYC status, verified bank details, OTP hashes, and `withdrawalLockedUntil`.
  3. `SubscriptionPlan` — Configurable pricing, product/image caps, sales fee %, and feature flags per tier.
  4. `SubscriptionPayment` — Audit log for Wallet & Paystack plan upgrades/renewals.
  5. `Product` & `ProductVariant` — Pricing, compare-at pricing, WebP image URLs, categories, and atomic stock counters.
  6. `Customer` — Per-store shoppers supporting both guest checkout and optional registered accounts (`isRegistered`, `emailVerified`, `passwordHash`, OTP hashes).
  7. `Order` & `OrderItem` — Server-calculated totals, shipping, promo codes, payment references, and fulfillment statuses.
  8. `Wallet` & `Transaction` — `availableBalance`, `escrowBalance` (Pending Next-Day Payout), and full `SALE` / `WITHDRAWAL` / `SUBSCRIPTION_DEDUCTION` audit ledger.
  9. `PromoCode` — Store-scoped discount codes with optional minimum spend, usage limits, and expiry dates.
  10. `PushSubscription` — VAPID push endpoints scoped to either a merchant `storeId` or `isAdmin: true` (Kredibly HQ).

---

## 6. Functional Specifications & User Journeys

### A. Merchant Onboarding & Dashboard (`/dashboard`)
1. **Sign-Up:** Full name, phone, permanent email (disposable emails blocked), strong password, and store name with live slug preview.
2. **Email Verification:** 6-digit email verification code required before login.
3. **Dashboard Modules:**
   * **Overview:** Live revenue, paid orders, onboarding checklist, and quick share link.
   * **Orders:** Filterable paid orders with terminal locks on `DELIVERED` and `CANCELLED` (preventing accidental reversals), automatic inventory restoration on cancel, and automated buyer status emails.
   * **Products:** Fast CRUD with variants, stock controls, and multi-select WebP uploads.
   * **Delivery:** State-based shipping fees and free-delivery thresholds (`/dashboard/delivery`).
   * **Promos & Offers:** Discount codes and storefront announcement banner (`/dashboard/promos`).
   * **Customers:** Searchable buyer directory with paid order totals.
   * **Wallet & Payouts:** Available balance, Pending Payout (Next Day), bank account setup, NIN/BVN KYC, and instant OTP withdrawals.
   * **Billing & Plans:** Plan comparison and 1-click Wallet/Paystack upgrades.
   * **Settings:** Branding, contact links, pass-fee toggle, and store profile.

### B. Buyer Storefront & Checkout (`*.kredibly.shop`)
* Mobile-first catalog with category navigation, search, variant selection, and persistent cart drawer.
* **2-Step Checkout:** Delivery details → Review & Pay (Bank Transfer, Card, or OPay). All prices, stock, shipping, promo discounts, and fees are calculated strictly on the server.
* **Optional Shopper Accounts:** Shoppers can create a store account (`/account`) to save delivery addresses and view past paid orders, or check out as guests in 30 seconds.
* **Verified Receipt & Tracking:** Redirects to `/[storeSlug]/orders/[orderNumber]` (with masked PII on unauthenticated lookups) and unlocks a pre-filled **Message Seller on WhatsApp** button.

### C. Payouts, Security & Kredibly HQ (`/admin`)
* **Daily 8:00 AM WAT Automatic Payouts:** Checks live Paystack balance, releases cleared prior-day sales from `escrowBalance` → `availableBalance`, and automatically transfers balances `≥ ₦110` (`₦100` net after ₦10 transfer fee) to the merchant's verified bank, sending plain-English `"Daily Payout Sent"` emails and push alerts.
* **Instant Withdrawals:** Available balance `≥ ₦110` can be withdrawn immediately after a 6-digit email OTP (standard Paystack transfer fee + ₦50 CBN stamp duty on payouts `≥ ₦10,000`).
* **Smart Name-Match Bank Lock:** Updating an existing bank account requires a 6-digit email OTP and server-side bank resolution. Accounts matching the merchant's verified name stay unlocked immediately; mismatched names trigger a 24-hour review hold + email & HQ push alert.
* **Kredibly HQ (`/admin`):** Role-gated Super Admin dashboard with **Total Sales**, Starter **Fee Revenue**, **Payouts & Financial Ledger** (`Live Paystack Balance`, `Total Owed to Merchants`, `Kredibly Profit (Available)`, `Pending Payouts`), 4-tier store management, KYC review queue (with merchant push alerts on decision), and a clean **Plan Pricing & Limits** modal editor.

---

## 7. Security Requirements (Enforced in Production)

* Strict backend authority over all financial and identity fields (prices, discounts, shipping, webhook `amount`/`NGN` currency, bank `accountName`, atomic wallet debits, and `storeId` ownership).
* Fail-fast production `JWT_SECRET` validation, rate limiting on all auth/OTP/wallet/shopper/checkout endpoints, active-store enforcement on checkout & promos, magic-byte upload validation, `\u003c`-escaped JSON-LD tags, and `/auth/me` verification before rendering Dashboard or HQ shells.
