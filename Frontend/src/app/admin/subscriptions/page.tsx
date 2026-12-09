"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { formatCurrency } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  CreditCard,
  TrendingUp,
  Users,
  Clock,
  Loader2,
  Search,
  Save,
  Settings2,
  Pencil,
  X,
} from "lucide-react";

type TierKey = "STARTER" | "STARTER_PLUS" | "PRO" | "BUSINESS";

interface PlanConfig {
  id: string;
  tier: TierKey;
  name: string;
  tagline?: string | null;
  monthlyPrice: number;
  annualPrice: number;
  maxProducts: number;
  maxImagesPerProduct: number;
  platformFeePercent: number;
  allowPassFee: boolean;
  allowPromoCodes: boolean;
  allowOfferBanner: boolean;
  allowCustomDomain: boolean;
  isActive: boolean;
}

interface StoreSubRow {
  id: string;
  name: string;
  slug: string;
  ownerName: string;
  ownerEmail: string;
  ownerPhone: string;
  subscriptionTier: TierKey;
  subscriptionEnd: string | null;
  daysRemaining: number | null;
  isInGracePeriod: boolean;
  productCount: number;
  totalPaid: number;
}

interface PaidBreakdown {
  tier: TierKey;
  name: string;
  monthlyPrice: number;
  totalPaid: number;
  paymentsCount: number;
  activeCount: number;
}

interface PaymentRecord {
  id: string;
  tier: TierKey;
  billingCycle: string;
  amount: number;
  paymentMethod: string;
  reference: string;
  periodEnd: string;
  createdAt: string;
  store: { name: string; slug: string };
}

interface AdminSubsData {
  totalPaidSubscriptionRevenue: number;
  freePlanProfit: number;
  freePlanSalesVolume: number;
  freePlanPaidOrders: number;
  freePlanStoresCount: number;
  activePaidSubscriptionsCount: number;
  expiringSoonCount: number;
  paidPlanBreakdown: PaidBreakdown[];
  plans: PlanConfig[];
  stores: StoreSubRow[];
  recentPayments: PaymentRecord[];
}

const TIER_LABELS: Record<TierKey, string> = {
  STARTER: "Starter (Free)",
  STARTER_PLUS: "Starter Plus",
  PRO: "Deluxe (Pro)",
  BUSINESS: "Ultimate (Scale)",
};

function CountdownBadge({
  tier,
  daysRemaining,
  isInGracePeriod,
}: {
  tier: TierKey;
  daysRemaining: number | null;
  isInGracePeriod: boolean;
}) {
  if (tier === "STARTER") {
    return <Badge variant="secondary">Free Plan</Badge>;
  }
  if (daysRemaining === null) {
    return <Badge variant="success">Lifetime / No Expiry</Badge>;
  }
  if (isInGracePeriod) {
    return (
      <Badge variant="destructive">
        Grace ({Math.abs(daysRemaining)}d overdue)
      </Badge>
    );
  }
  if (daysRemaining < 0) {
    return <Badge variant="destructive">Expired</Badge>;
  }
  if (daysRemaining === 0) {
    return <Badge variant="warning">Expires today</Badge>;
  }
  if (daysRemaining <= 7) {
    return <Badge variant="warning">{daysRemaining}d left</Badge>;
  }
  return <Badge variant="success">{daysRemaining}d left</Badge>;
}

export default function AdminSubscriptionsPage() {
  const [data, setData] = useState<AdminSubsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [tierFilter, setTierFilter] = useState<string>("ALL");

  const [editingPlans, setEditingPlans] = useState<Record<string, PlanConfig>>({});
  const [activeEditTier, setActiveEditTier] = useState<TierKey | null>(null);
  const [savingTier, setSavingTier] = useState<string | null>(null);

  const loadData = async () => {
    try {
      const res = await api.get("/admin/subscriptions");
      const d: AdminSubsData = res.data.data;
      setData(d);
      const map: Record<string, PlanConfig> = {};
      d.plans.forEach((p) => {
        map[p.tier] = { ...p };
      });
      setEditingPlans(map);
    } catch {
      toast.error("Failed to load subscription analytics.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const filteredStores = useMemo(() => {
    if (!data) return [];
    return data.stores.filter((s) => {
      if (tierFilter === "EXPIRING") {
        if (
          s.subscriptionTier === "STARTER" ||
          s.daysRemaining === null ||
          s.daysRemaining > 7
        ) {
          return false;
        }
      } else if (tierFilter !== "ALL" && s.subscriptionTier !== tierFilter) {
        return false;
      }

      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.slug.toLowerCase().includes(q) ||
        s.ownerName.toLowerCase().includes(q) ||
        s.ownerEmail.toLowerCase().includes(q)
      );
    });
  }, [data, tierFilter, searchQuery]);

  const handleSavePlan = async (tier: TierKey) => {
    const plan = editingPlans[tier];
    if (!plan) return;
    if (
      !Number.isFinite(plan.monthlyPrice) ||
      plan.monthlyPrice < 0 ||
      !Number.isFinite(plan.annualPrice) ||
      plan.annualPrice < 0
    ) {
      toast.error("Prices cannot be negative.");
      return;
    }
    if (!Number.isInteger(plan.maxProducts) || plan.maxProducts < 1) {
      toast.error("Max products must be at least 1.");
      return;
    }
    if (
      !Number.isInteger(plan.maxImagesPerProduct) ||
      plan.maxImagesPerProduct < 1 ||
      plan.maxImagesPerProduct > 10
    ) {
      toast.error("Max images must be 1–10.");
      return;
    }
    if (
      !Number.isFinite(plan.platformFeePercent) ||
      plan.platformFeePercent < 0 ||
      plan.platformFeePercent > 20
    ) {
      toast.error("Fee must be between 0% and 20%.");
      return;
    }
    setSavingTier(tier);
    try {
      await api.put(`/admin/subscriptions/plans/${tier}`, {
        name: plan.name,
        tagline: plan.tagline,
        monthlyPrice: plan.monthlyPrice,
        annualPrice: plan.annualPrice,
        maxProducts: plan.maxProducts,
        maxImagesPerProduct: plan.maxImagesPerProduct,
        platformFeePercent: plan.platformFeePercent,
        allowPassFee: plan.allowPassFee,
        allowPromoCodes: plan.allowPromoCodes,
        allowOfferBanner: plan.allowOfferBanner,
        allowCustomDomain: plan.allowCustomDomain,
      });
      toast.success("Plan updated.");
      setActiveEditTier(null);
      await loadData();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to update plan.");
    } finally {
      setSavingTier(null);
    }
  };

  if (loading || !data) {
    return (
      <div className="py-20 flex justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-[#2e1065]" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0f172a] tracking-tight">
          Subscriptions &amp; Plan Revenue
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-1">
          Monitor paid plan revenue, free-tier transaction profit, active subscriptions, and account countdowns.
        </p>
      </div>

      {/* Top KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Card className="border-slate-200 bg-white">
          <CardContent className="p-4 sm:p-5 space-y-1.5">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Paid Plan Revenue</span>
              <CreditCard className="w-4 h-4 text-[#2e1065]" />
            </div>
            <p className="font-mono text-xl sm:text-2xl font-extrabold text-[#0f172a]">
              {formatCurrency(data.totalPaidSubscriptionRevenue)}
            </p>
            <p className="text-[11px] text-slate-500">
              All completed plan payments
            </p>
          </CardContent>
        </Card>

        <Card className="border-emerald-200 bg-emerald-50/40">
          <CardContent className="p-4 sm:p-5 space-y-1.5">
            <div className="flex items-center justify-between text-xs text-emerald-700 font-semibold">
              <span>Free Plan Profit (1.5%)</span>
              <TrendingUp className="w-4 h-4 text-emerald-600" />
            </div>
            <p className="font-mono text-xl sm:text-2xl font-extrabold text-emerald-900">
              {formatCurrency(data.freePlanProfit)}
            </p>
            <p className="text-[11px] text-emerald-700">
              {data.freePlanPaidOrders} orders · {data.freePlanStoresCount} free stores
            </p>
          </CardContent>
        </Card>

        <Card className="border-slate-200 bg-white">
          <CardContent className="p-4 sm:p-5 space-y-1.5">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Active Paid Subs</span>
              <Users className="w-4 h-4 text-[#2e1065]" />
            </div>
            <p className="font-mono text-xl sm:text-2xl font-extrabold text-[#0f172a]">
              {data.activePaidSubscriptionsCount}
            </p>
            <p className="text-[11px] text-slate-500">
              Currently active paid stores
            </p>
          </CardContent>
        </Card>

        <Card className="border-amber-200 bg-amber-50/40">
          <CardContent className="p-4 sm:p-5 space-y-1.5">
            <div className="flex items-center justify-between text-xs text-amber-800 font-semibold">
              <span>Expiring in ≤ 7 Days</span>
              <Clock className="w-4 h-4 text-amber-600" />
            </div>
            <p className="font-mono text-xl sm:text-2xl font-extrabold text-amber-900">
              {data.expiringSoonCount}
            </p>
            <p className="text-[11px] text-amber-700">
              Auto-reminded at 3d &amp; 1d
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Paid Plan Revenue Breakdown */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {data.paidPlanBreakdown.map((item) => (
          <Card key={item.tier} className="border-slate-200 bg-white">
            <CardContent className="p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-[#2e1065]">
                  {item.name}
                </span>
                <Badge variant="secondary">{item.activeCount} active</Badge>
              </div>
              <p className="font-mono text-2xl font-extrabold text-[#0f172a]">
                {formatCurrency(item.totalPaid)}
              </p>
              <p className="text-xs text-slate-500">
                {item.paymentsCount} payments · {formatCurrency(item.monthlyPrice)}/mo
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Plan Pricing & Limits (Clean Summary + Focused Edit Modal) */}
      <Card className="border-slate-200 bg-white">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Settings2 className="w-4 h-4 text-[#2e1065]" />
            <span>Plan Pricing &amp; Limits</span>
          </CardTitle>
          <CardDescription className="text-xs">
            View what each plan includes, or click Edit to adjust prices and limits.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {data.plans.map((p) => {
            const enabledFeatures = [
              p.allowPassFee && "Buyer Pays Checkout Fee",
              p.allowPromoCodes && "Promo Codes",
              p.allowOfferBanner && "Offer Banner",
              p.allowCustomDomain && "Custom Domain",
            ].filter(Boolean) as string[];

            return (
              <div
                key={p.tier}
                className="border border-slate-200 rounded-xl p-4 bg-slate-50/50 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-bold text-sm text-[#0f172a]">{p.name}</p>
                      <p className="text-xs font-semibold text-[#2e1065] mt-0.5">
                        {p.monthlyPrice === 0
                          ? "Free"
                          : `${formatCurrency(p.monthlyPrice)}/mo · ${formatCurrency(p.annualPrice)}/yr`}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setEditingPlans((prev) => ({
                          ...prev,
                          [p.tier]: { ...p },
                        }));
                        setActiveEditTier(p.tier);
                      }}
                      className="h-8 px-2.5 text-xs shrink-0"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </Button>
                  </div>

                  <p className="text-xs text-slate-600">
                    Up to <strong>{p.maxProducts.toLocaleString()}</strong> products ·{" "}
                    <strong>{p.maxImagesPerProduct}</strong>{" "}
                    {p.maxImagesPerProduct === 1 ? "photo" : "photos"} each ·{" "}
                    <strong>{p.platformFeePercent}%</strong> sales fee
                  </p>
                </div>

                {enabledFeatures.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1 border-t border-slate-200/70">
                    {enabledFeatures.map((label) => (
                      <span
                        key={label}
                        className="px-2 py-0.5 rounded-full text-[10.5px] font-medium bg-white border border-slate-200 text-slate-700"
                      >
                        {label}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* Focused Single-Plan Edit Modal */}
      {activeEditTier && editingPlans[activeEditTier] && (() => {
        const draft = editingPlans[activeEditTier];
        return (
          <div className="fixed inset-0 z-50 bg-slate-950/40 backdrop-blur-[2px] flex items-center justify-center p-4">
            <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 max-w-md w-full shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-lg font-bold text-[#0f172a]">
                    Edit {draft.name}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Changes apply immediately to new upgrades and store limits.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveEditTier(null)}
                  className="p-1.5 rounded-full hover:bg-slate-100 text-slate-500 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="text-[11px] font-semibold text-slate-700">
                    Monthly Price (₦)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={draft.monthlyPrice}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (!Number.isFinite(val)) return;
                      setEditingPlans((prev) => ({
                        ...prev,
                        [activeEditTier]: { ...draft, monthlyPrice: val },
                      }));
                    }}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#2e1065] focus:outline-none font-mono"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-700">
                    Yearly Price (₦)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={draft.annualPrice}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (!Number.isFinite(val)) return;
                      setEditingPlans((prev) => ({
                        ...prev,
                        [activeEditTier]: { ...draft, annualPrice: val },
                      }));
                    }}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#2e1065] focus:outline-none font-mono"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-700">
                    Product Limit
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={draft.maxProducts}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (!Number.isFinite(val)) return;
                      setEditingPlans((prev) => ({
                        ...prev,
                        [activeEditTier]: { ...draft, maxProducts: val },
                      }));
                    }}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#2e1065] focus:outline-none font-mono"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-700">
                    Photos per Product
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={draft.maxImagesPerProduct}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (!Number.isFinite(val)) return;
                      setEditingPlans((prev) => ({
                        ...prev,
                        [activeEditTier]: { ...draft, maxImagesPerProduct: val },
                      }));
                    }}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#2e1065] focus:outline-none font-mono"
                  />
                </div>
                <div className="col-span-2">
                  <label className="text-[11px] font-semibold text-slate-700">
                    Kredibly Sales Fee (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={20}
                    step="0.1"
                    value={draft.platformFeePercent}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (!Number.isFinite(val)) return;
                      setEditingPlans((prev) => ({
                        ...prev,
                        [activeEditTier]: { ...draft, platformFeePercent: val },
                      }));
                    }}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#2e1065] focus:outline-none font-mono"
                  />
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-100">
                <p className="text-[11px] font-semibold text-slate-700">
                  Included Features
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  {[
                    { key: "allowPassFee", label: "Buyer Pays Checkout Fee" },
                    { key: "allowPromoCodes", label: "Promo Codes" },
                    { key: "allowOfferBanner", label: "Store Offer Banner" },
                    { key: "allowCustomDomain", label: "Custom Domain" },
                  ].map((flag) => (
                    <label
                      key={flag.key}
                      className="flex items-center gap-2 p-2 rounded-lg border border-slate-200/80 bg-slate-50/50 cursor-pointer text-slate-700"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean((draft as any)[flag.key])}
                        onChange={(e) =>
                          setEditingPlans((prev) => ({
                            ...prev,
                            [activeEditTier]: {
                              ...draft,
                              [flag.key]: e.target.checked,
                            },
                          }))
                        }
                        className="rounded border-slate-300 text-[#2e1065]"
                      />
                      <span>{flag.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setActiveEditTier(null)}
                  disabled={savingTier === activeEditTier}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => handleSavePlan(activeEditTier)}
                  disabled={savingTier === activeEditTier}
                  className="bg-[#2e1065] hover:bg-[#3b0764] text-white"
                >
                  {savingTier === activeEditTier ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <>
                      <Save className="w-3.5 h-3.5 mr-1" />
                      Save Changes
                    </>
                  )}
                </Button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Store Accounts & Days Countdown */}
      <Card className="border-slate-200 bg-white">
        <CardHeader className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base">
                Store Accounts &amp; Subscription Countdown
              </CardTitle>
              <CardDescription className="text-xs">
                Track days remaining on every merchant account across all tiers.
              </CardDescription>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search store or owner..."
                className="w-full pl-8 pr-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-[#2e1065]"
              />
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {[
              { id: "ALL", label: "All Stores" },
              { id: "STARTER_PLUS", label: "Starter Plus" },
              { id: "PRO", label: "Deluxe (Pro)" },
              { id: "BUSINESS", label: "Ultimate" },
              { id: "STARTER", label: "Starter (Free)" },
              { id: "EXPIRING", label: "Expiring ≤ 7d" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTierFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition ${
                  tierFilter === tab.id
                    ? "bg-[#2e1065] text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </CardHeader>

        <CardContent>
          {/* Mobile Cards */}
          <div className="md:hidden divide-y divide-slate-100 border border-slate-100 rounded-xl overflow-hidden">
            {filteredStores.map((s) => (
              <div key={s.id} className="p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#0f172a] truncate">{s.name}</p>
                    <p className="text-[11px] font-mono text-slate-500 truncate">
                      {s.slug}.kredibly.shop
                    </p>
                  </div>
                  <CountdownBadge
                    tier={s.subscriptionTier}
                    daysRemaining={s.daysRemaining}
                    isInGracePeriod={s.isInGracePeriod}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-600">
                  <span>{TIER_LABELS[s.subscriptionTier]}</span>
                  <span className="font-mono font-bold text-[#0f172a]">
                    Paid: {formatCurrency(s.totalPaid)}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto border border-slate-100 rounded-xl">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] uppercase tracking-wider text-slate-500 bg-slate-50/70">
                  <th className="py-3 px-4 font-semibold">Store</th>
                  <th className="py-3 px-4 font-semibold">Owner</th>
                  <th className="py-3 px-4 font-semibold">Plan</th>
                  <th className="py-3 px-4 font-semibold">Countdown</th>
                  <th className="py-3 px-4 font-semibold text-right">Total Paid</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredStores.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/80 transition">
                    <td className="py-3 px-4">
                      <p className="font-bold text-[#0f172a]">{s.name}</p>
                      <p className="text-[11px] font-mono text-slate-500">
                        {s.slug}.kredibly.shop · {s.productCount} products
                      </p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-[#0f172a]">{s.ownerName}</p>
                      <p className="text-[11px] text-slate-500">{s.ownerEmail}</p>
                    </td>
                    <td className="py-3 px-4 font-semibold text-[#2e1065]">
                      {TIER_LABELS[s.subscriptionTier]}
                    </td>
                    <td className="py-3 px-4">
                      <CountdownBadge
                        tier={s.subscriptionTier}
                        daysRemaining={s.daysRemaining}
                        isInGracePeriod={s.isInGracePeriod}
                      />
                      {s.subscriptionEnd && s.subscriptionTier !== "STARTER" && (
                        <p className="text-[10px] text-slate-400 mt-0.5">
                          Ends {new Date(s.subscriptionEnd).toLocaleDateString("en-NG")}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-[#0f172a]">
                      {formatCurrency(s.totalPaid)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
