# Kredibly

> **The Simple Online Store Builder for Social Media Sellers in Nigeria**

Kredibly (`https://www.usekredibly.com`) lets Instagram, WhatsApp, and TikTok merchants in Nigeria launch a professional online store (`yourbrand.kredibly.shop`) in under 2 minutes, showcase products with variants and delivery rates, accept instant bank transfers, cards, and OPay via Paystack, and receive automatic daily 8:00 AM bank payouts or instant withdrawals directly to any Nigerian bank.

---

## Live Production Architecture

| Layer | Hosting / Stack | Live Domain |
| :--- | :--- | :--- |
| **Frontend** | Next.js 14 (App Router), TypeScript, Tailwind CSS, Zustand, PWA (`sw.js`) | `https://www.usekredibly.com` & `https://<slug>.kredibly.shop` (Vercel) |
| **Backend API** | Node.js, Express, TypeScript, Prisma ORM, PostgreSQL | `https://api.usekredibly.com` (Ubuntu VPS · PM2 · Nginx · GitHub Actions CI/CD) |
| **Payments** | Dynamic `PaymentGateway` adapter — **Paystack** (active primary) + **Nomba** (standby) | Live NGN Bank Transfer, Card, OPay & Bank Payouts |
| **Identity & Comms** | Dojah / Prembly NIN & BVN KYC · Resend Email · Web Push (VAPID) | Instant order receipts, payout emails & push alerts |

---

## Key Capabilities (Live in Production)

### Storefronts & Shopping Experience
* **2-Minute Storefront Launch**: Claim a custom handle (`yourbrand.kredibly.shop`), upload logo/banner, and publish immediately.
* **Fast Mobile-First Catalog & SEO**: Dynamic OpenGraph previews for WhatsApp/Instagram sharing, structured JSON-LD metadata, `sitemap.xml`, `robots.txt`, and `llms.txt`.
* **2-Step Guest Checkout + Optional Shopper Accounts**: Buy in seconds without forced sign-up, or register a storefront account (`/[storeSlug]/account`) with email verification, saved delivery address, and order history.
* **Automated Delivery Zones & Promo Codes**: State-based delivery pricing, free-delivery thresholds, percentage/fixed promo codes, and storefront offer banners.
* **Post-Payment WhatsApp Order Confirmation**: Verified order receipt pages (`/[storeSlug]/orders/[orderNumber]`) with direct WhatsApp seller links and public order tracking.

### Payments, Wallets & Payouts
* **Multi-Channel Checkout**: Instant Bank Transfer (`Paystack-Titan` dynamic checkout accounts), Debit Cards, USSD, and OPay.
* **Transparent Fee Passing**: Buyers cover Paystack's processing fee at checkout by default (`1.5%` under ₦2,500; `1.5% + ₦100` capped at ₦2,000 above) so paid-plan merchants keep **100%** of product + shipping revenue.
* **Daily 8:00 AM Automatic Bank Payouts & Instant Withdrawals**:
  * Cleared prior-day sales (`≥ ₦110` gross / `₦100` net after ₦10 transfer fee) automatically settle to the merchant's verified Nigerian bank every morning at **8:00 AM WAT**.
  * Merchants can also withdraw any available balance (`≥ ₦110`) immediately after 6-digit email OTP verification.
* **Smart Name-Match Bank Security**: Updating a payout bank requires a 6-digit email OTP and server-side bank account resolution; accounts matching the merchant's verified profile stay unlocked immediately, while third-party/mismatched names trigger a 24-hour review hold and HQ push alert.

### Merchant Dashboard (`/dashboard`)
* **Dedicated Navigation**: Overview, Orders (with terminal-state locks on `DELIVERED` / `CANCELLED` orders & automatic stock restoration on cancel), Products (client-side WebP compression, variants, stock alerts), Customers, **Delivery**, **Promos & Offers**, Wallet & Payouts, Billing & Plans, and Store Settings.
* **Real-Time Alerts**: Web Push PWA notifications (`sw.js`) + email receipts for new paid orders, daily payouts, withdrawals, KYC decisions, and subscription reminders.

### 4-Tier Subscription Plans
| Plan | Monthly | Annual | Product Limit | Photos / Product | Kredibly Sales Fee |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Starter (Free)** | ₦0 | ₦0 | 10 | 2 | 1.5% |
| **Starter Plus** | ₦5,000 | ₦50,000 | 50 | 2 | 0% |
| **Deluxe (Pro)** | ₦10,000 | ₦100,000 | 200 | 3 | 0% |
| **Ultimate (Scale)** | ₦20,000 | ₦200,000 | 2,000 | 5 | 0% |

* Supports upgrades via **Paystack Checkout** or **Kredibly Wallet**, automated expiry reminder emails (7d, 3d, 1d), 3-day grace period, and automatic downgrade to Starter upon expiry.

### Kredibly HQ (`/admin`)
* Super Admin command center for platform sales totals, Starter fee revenue, live Paystack balance vs. merchant liability reconciliation (`Kredibly Profit (Available)`), 4-tier store management, simplified plan pricing & limit editor, platform orders, KYC review queue, and HQ Web Push notifications (including daily 8:00 AM summary).

---

## Security & Reliability Highlights
* **Strict Backend Authority**: All product prices, stock counts, shipping fees, promo discounts, webhook amounts (`NGN`), bank account names (`resolveAccount`), and wallet debits (`updateMany` atomic checks) are computed and verified server-side.
* **Auth & Abuse Protection**: Production fail-fast `JWT_SECRET` guard, `bcryptjs` password hashing, disposable email blocking, IP rate limiting on auth/OTP/checkout/wallet routes, and strict `storeId` tenant scoping.
* **Upload & XSS Hardening**: Magic-byte verification for image uploads (JPEG/PNG/WebP only), `X-Content-Type-Options: nosniff`, Helmet security headers, and `\u003c`-escaped JSON-LD scripts.
* **Zero Cloud Media Overhead**: Client-compressed WebP images stored on VPS disk with daily automated orphan image cleanup (`CleanupService`).

---

## Project Structure

```text
Kredibly II/
├── Frontend/                   # Next.js 14 App Router (Vercel)
│   ├── public/                 # PWA manifest, service worker (sw.js), icons, llms.txt
│   └── src/
│       ├── app/                # Landing, SEO guides/blog, /[storeSlug], /dashboard, /admin
│       ├── components/         # Storefront, Dashboard, HQ & UI components
│       ├── lib/                # API client, notifications, formatting utilities
│       └── store/              # Zustand state (auth, cart, shopper)
├── Backend/                    # Express & TypeScript API (Ubuntu VPS + PM2)
│   ├── prisma/                 # PostgreSQL schema & migrations
│   └── src/
│       ├── config/             # Environment validation & Prisma client
│       ├── controllers/        # Auth, Checkout, Orders, Products, Uploads, Wallet, Webhooks
│       ├── middleware/         # JWT auth, Admin guard, Rate limiting, Error handler
│       ├── routes/             # REST route definitions
│       ├── services/           # Core business logic, Paystack/Nomba, Email, Push, Cleanup
│       └── validators/         # Zod schemas
├── .github/workflows/          # Automated VPS Backend deployment on push to main
├── PRD.md                      # Original Product Requirements Document
└── ROADMAP.md                  # Completed Milestones & Next Roadmap
```

---

## Local Development

### Prerequisites
* Node.js v18+
* PostgreSQL 15+

### 1. Backend
```bash
cd Backend
cp .env.example .env   # Fill in DATABASE_URL, JWT_SECRET, PAYSTACK_SECRET_KEY, etc.
npm install
npx prisma generate
npx prisma db push
npm run dev
```

### 2. Frontend
```bash
cd Frontend
cp .env.example .env.local   # Set NEXT_PUBLIC_API_URL=http://localhost:5000/api
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## License
Private & Proprietary — Akinbyte Technologies Limited. All rights reserved.
