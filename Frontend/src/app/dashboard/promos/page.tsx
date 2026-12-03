"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { formatCurrency, formatNumberInput, parseNumberInput } from "@/lib/utils";
import { ShippingConfig } from "@/types/storefront";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Megaphone,
  Tag,
  Plus,
  Trash2,
  Loader2,
  Save,
  RotateCcw,
  Copy,
  ChevronDown,
  ChevronUp,
  Lock,
} from "lucide-react";

interface PromoCode {
  id: string;
  code: string;
  discountType: "PERCENTAGE" | "FIXED";
  discountValue: number | string;
  minOrderAmount?: number | string | null;
  maxUses?: number | null;
  usedCount: number;
  expiresAt?: string | null;
  isActive: boolean;
}

const DEFAULT_BANNER_CONFIG: ShippingConfig = {
  defaultFee: 0,
  freeDeliveryEnabled: false,
  freeDeliveryScope: "ALL",
  freeDeliveryStates: [],
  freeDeliveryMinOrder: null,
  stateRates: {},
  offerBannerEnabled: false,
  offerBannerText: "",
  offerBannerExpiresAt: null,
};

export default function PromosAndOffersPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [savingBanner, setSavingBanner] = useState(false);
  const [subscriptionTier, setSubscriptionTier] = useState("STARTER");
  const [storeSlug, setStoreSlug] = useState("mystore");

  const [shippingConfig, setShippingConfig] = useState<ShippingConfig>(
    DEFAULT_BANNER_CONFIG
  );
  const [initialBanner, setInitialBanner] = useState({
    offerBannerEnabled: false,
    offerBannerText: "",
    offerBannerExpiresAt: null as string | null,
  });

  // Promo code state
  const [promos, setPromos] = useState<PromoCode[]>([]);
  const [creatingPromo, setCreatingPromo] = useState(false);
  const [promoCode, setPromoCode] = useState("");
  const [discountType, setDiscountType] = useState<"PERCENTAGE" | "FIXED">(
    "PERCENTAGE"
  );
  const [discountValue, setDiscountValue] = useState("");
  const [showOptionalRules, setShowOptionalRules] = useState(false);
  const [minOrderAmount, setMinOrderAmount] = useState("");
  const [maxUses, setMaxUses] = useState("");
  const [expiresAt, setExpiresAt] = useState("");

  useEffect(() => {
    const fetchAll = async () => {
      try {
        const [settingsRes, promosRes] = await Promise.all([
          api.get("/store/settings"),
          api.get("/store/promos"),
        ]);

        const store = settingsRes.data.data;
        setSubscriptionTier(store?.subscriptionTier || "STARTER");
        setStoreSlug(store?.slug || "mystore");

        const cfg = store?.shippingConfig;
        if (cfg && typeof cfg === "object") {
          const loaded: ShippingConfig = {
            defaultFee: Number(cfg.defaultFee || 0),
            freeDeliveryEnabled: Boolean(cfg.freeDeliveryEnabled),
            freeDeliveryScope: cfg.freeDeliveryScope || "ALL",
            freeDeliveryStates: Array.isArray(cfg.freeDeliveryStates)
              ? cfg.freeDeliveryStates
              : [],
            freeDeliveryMinOrder: cfg.freeDeliveryMinOrder ?? null,
            stateRates: cfg.stateRates || {},
            offerBannerEnabled: Boolean(cfg.offerBannerEnabled),
            offerBannerText: cfg.offerBannerText || "",
            offerBannerExpiresAt: cfg.offerBannerExpiresAt || null,
          };
          setShippingConfig(loaded);
          setInitialBanner({
            offerBannerEnabled: Boolean(loaded.offerBannerEnabled),
            offerBannerText: loaded.offerBannerText || "",
            offerBannerExpiresAt: loaded.offerBannerExpiresAt || null,
          });
        }

        setPromos(promosRes.data.data || []);
      } catch (err: any) {
        if (err.response?.status === 401) {
          router.push("/login");
        } else {
          toast.error("Failed to load promos & offers.");
        }
      } finally {
        setLoading(false);
      }
    };

    fetchAll();
  }, [router]);

  const hasBannerChanges =
    Boolean(shippingConfig.offerBannerEnabled) !== initialBanner.offerBannerEnabled ||
    (shippingConfig.offerBannerText || "") !== initialBanner.offerBannerText ||
    (shippingConfig.offerBannerExpiresAt || null) !==
      initialBanner.offerBannerExpiresAt;

  const handleSaveBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      shippingConfig.offerBannerEnabled &&
      !shippingConfig.offerBannerText?.trim()
    ) {
      toast.error("Enter announcement text before saving.");
      return;
    }
    setSavingBanner(true);
    try {
      await api.put("/store/settings", { shippingConfig });
      setInitialBanner({
        offerBannerEnabled: Boolean(shippingConfig.offerBannerEnabled),
        offerBannerText: shippingConfig.offerBannerText || "",
        offerBannerExpiresAt: shippingConfig.offerBannerExpiresAt || null,
      });
      toast.success("Banner updated!");
    } catch (err: any) {
      toast.error(
        err.response?.data?.message || "Failed to save announcement bar."
      );
    } finally {
      setSavingBanner(false);
    }
  };

  const handleDiscardBanner = () => {
    setShippingConfig((prev) => ({
      ...prev,
      offerBannerEnabled: initialBanner.offerBannerEnabled,
      offerBannerText: initialBanner.offerBannerText,
      offerBannerExpiresAt: initialBanner.offerBannerExpiresAt,
    }));
  };

  const canUsePromoCodes =
    subscriptionTier === "PRO" || subscriptionTier === "BUSINESS";

  const parsedDiscountValue =
    discountType === "PERCENTAGE"
      ? Number(discountValue)
      : parseNumberInput(discountValue);
  const isPromoValid =
    promoCode.trim().length >= 3 &&
    parsedDiscountValue >= 1 &&
    (discountType !== "PERCENTAGE" || parsedDiscountValue <= 100);

  const handleCreatePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isPromoValid) return;
    setCreatingPromo(true);
    try {
      const res = await api.post("/store/promos", {
        code: promoCode.trim().toUpperCase(),
        discountType,
        discountValue: parsedDiscountValue,
        minOrderAmount: minOrderAmount ? parseNumberInput(minOrderAmount) : null,
        maxUses: maxUses ? Number(maxUses) : null,
        expiresAt: expiresAt || null,
      });
      setPromos((prev) => [res.data.data, ...prev]);
      setPromoCode("");
      setDiscountValue("");
      setMinOrderAmount("");
      setMaxUses("");
      setExpiresAt("");
      toast.success("Discount code created!");
    } catch (err: any) {
      toast.error(
        err.response?.data?.message || "Failed to create discount code."
      );
    } finally {
      setCreatingPromo(false);
    }
  };

  const handleTogglePromo = async (promo: PromoCode) => {
    try {
      const res = await api.patch(`/store/promos/${promo.id}`, {
        isActive: !promo.isActive,
      });
      setPromos((prev) =>
        prev.map((p) => (p.id === promo.id ? res.data.data : p))
      );
    } catch {
      toast.error("Failed to update discount code.");
    }
  };

  const handleDeletePromo = async (id: string) => {
    try {
      await api.delete(`/store/promos/${id}`);
      setPromos((prev) => prev.filter((p) => p.id !== id));
      toast.success("Discount code deleted.");
    } catch {
      toast.error("Failed to delete discount code.");
    }
  };

  const handleCopyPromoShare = (promo: PromoCode) => {
    const offText =
      promo.discountType === "PERCENTAGE"
        ? `${Number(promo.discountValue)}% OFF`
        : `${formatCurrency(promo.discountValue)} OFF`;
    const msg = `Shop now at https://${storeSlug}.kredibly.shop and use code ${promo.code} at checkout for ${offText}!`;
    navigator.clipboard.writeText(msg);
    toast.success("Promo text copied!");
  };

  if (loading) {
    return (
      <div className="py-20 flex justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-[#2e1065]" />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-[#0f172a] tracking-tight">
          Promos &amp; Offers
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          Highlight special notices at the top of your shop or create checkout discount codes.
        </p>
      </div>

      {/* 1. Storefront Top Announcement Bar */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-[#2e1065]/10 flex items-center justify-center text-[#2e1065]">
              <Megaphone className="w-4 h-4" />
            </div>
            <div>
              <CardTitle>Top Announcement Bar (Text Notice)</CardTitle>
              <CardDescription>
                Shows a colored notice bar at the very top of your shop — great for dispatch hours, free gifts, or sale alerts. (Does not change product prices.)
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSaveBanner} className="space-y-4">
            <label className="flex items-center justify-between cursor-pointer gap-4 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <div>
                <p className="text-xs font-bold text-[#0f172a]">
                  Show Announcement Bar on My Storefront
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Every visitor sees this message first when they open your link.
                </p>
              </div>
              <input
                type="checkbox"
                checked={Boolean(shippingConfig.offerBannerEnabled)}
                onChange={(e) =>
                  setShippingConfig({
                    ...shippingConfig,
                    offerBannerEnabled: e.target.checked,
                  })
                }
                className="w-4 h-4 accent-[#2e1065] cursor-pointer shrink-0"
              />
            </label>

            {shippingConfig.offerBannerEnabled && (
              <div className="space-y-3.5 pt-1">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-[#0f172a]">
                      Announcement Text
                    </label>
                    <span className="text-[11px] text-slate-400">
                      {(shippingConfig.offerBannerText || "").length}/120
                    </span>
                  </div>
                  <input
                    type="text"
                    maxLength={120}
                    placeholder="e.g. Same-day Lagos dispatch for orders before 2 PM"
                    value={shippingConfig.offerBannerText || ""}
                    onChange={(e) =>
                      setShippingConfig({
                        ...shippingConfig,
                        offerBannerText: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-xs sm:text-sm text-[#0f172a] placeholder-slate-400 focus:outline-none focus:border-[#2e1065]"
                  />
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[11px] text-slate-500">Quick ideas:</span>
                  {[
                    "Same-day Lagos dispatch for orders before 2 PM",
                    "Free gift on all orders above ₦30,000",
                    "Weekend Flash Sale — limited stock available!",
                    "Use code WELCOME10 at checkout for 10% OFF",
                  ].map((idea) => (
                    <button
                      key={idea}
                      type="button"
                      onClick={() =>
                        setShippingConfig({
                          ...shippingConfig,
                          offerBannerText: idea,
                        })
                      }
                      className="px-2.5 py-1 rounded-full bg-slate-50 border border-slate-200 hover:border-[#2e1065] text-[11px] text-slate-600 transition cursor-pointer"
                    >
                      {idea}
                    </button>
                  ))}
                </div>

                <div className="max-w-xs">
                  <label className="block text-xs font-semibold text-[#0f172a] mb-1.5">
                    Auto-Hide After Date (Optional)
                  </label>
                  <input
                    type="date"
                    value={shippingConfig.offerBannerExpiresAt || ""}
                    onChange={(e) =>
                      setShippingConfig({
                        ...shippingConfig,
                        offerBannerExpiresAt: e.target.value || null,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-[#0f172a]"
                  />
                </div>

                {shippingConfig.offerBannerText?.trim() && (
                  <div className="space-y-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Storefront Preview
                    </span>
                    <div className="w-full rounded-lg bg-[#2e1065] text-white text-center py-2 px-3 text-[11px] sm:text-xs font-semibold tracking-wide">
                      {shippingConfig.offerBannerText.trim()}
                    </div>
                  </div>
                )}
              </div>
            )}

            {hasBannerChanges && (
              <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-in fade-in">
                <p className="text-xs font-medium text-slate-600">
                  You have unsaved announcement changes.
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleDiscardBanner}
                    disabled={savingBanner}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Discard</span>
                  </Button>
                  <Button type="submit" size="sm" disabled={savingBanner}>
                    {savingBanner ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5" />
                    )}
                    <span>Save Bar</span>
                  </Button>
                </div>
              </div>
            )}
          </form>
        </CardContent>
      </Card>

      {/* 2. Checkout Discount Codes */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-[#0f172a]">
                <Tag className="w-4 h-4" />
              </div>
              <div>
                <CardTitle>Discount Codes (Price Cut at Checkout)</CardTitle>
                <CardDescription>
                  Give customers a short word (like <strong>WELCOME10</strong>) to type at checkout for an instant discount.
                </CardDescription>
              </div>
            </div>
            {!canUsePromoCodes && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#2e1065]/10 text-[#2e1065] text-[11px] font-bold">
                <Lock className="w-3 h-3" />
                Deluxe Pro Feature
              </span>
            )}
          </div>
        </CardHeader>

        <CardContent className="space-y-6">
          {!canUsePromoCodes ? (
            <div className="p-5 rounded-2xl bg-[#f5f3ff] border border-[#2e1065]/15 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-sm font-bold text-[#0f172a]">
                  Unlock Checkout Discount Codes
                </p>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Create promo codes like <strong className="font-mono">WELCOME10</strong> (10% off) or{" "}
                  <strong className="font-mono">SAVE2000</strong> (₦2,000 off) on{" "}
                  <strong>Deluxe (Pro)</strong> or <strong>Ultimate</strong> plans — plus 0% Kredibly commission.
                </p>
              </div>
              <Link
                href="/dashboard/billing"
                className="shrink-0 px-4 py-2.5 rounded-xl bg-[#2e1065] hover:bg-[#3b0764] text-white text-xs font-bold text-center transition"
              >
                Upgrade Plan
              </Link>
            </div>
          ) : (
            <>
              <form
                onSubmit={handleCreatePromo}
                className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-4"
              >
                {/* 1-tap starter templates */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[11px] font-semibold text-slate-500">
                    Quick templates:
                  </span>
                  {[
                    { code: "WELCOME10", type: "PERCENTAGE" as const, val: "10", label: "WELCOME10 (10% off)" },
                    { code: "SAVE2000", type: "FIXED" as const, val: "2,000", label: "SAVE2000 (₦2,000 off)" },
                    { code: "VIP15", type: "PERCENTAGE" as const, val: "15", label: "VIP15 (15% off)" },
                  ].map((tpl) => (
                    <button
                      key={tpl.code}
                      type="button"
                      onClick={() => {
                        setPromoCode(tpl.code);
                        setDiscountType(tpl.type);
                        setDiscountValue(tpl.val);
                      }}
                      className="px-2.5 py-1 rounded-full bg-white border border-slate-200 hover:border-[#2e1065] text-[11px] font-medium text-slate-700 transition cursor-pointer"
                    >
                      {tpl.label}
                    </button>
                  ))}
                </div>

                {/* Essential 3 inputs */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      1. Code Buyers Type *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. WELCOME10"
                      value={promoCode}
                      onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                      className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-mono uppercase text-[#0f172a]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      2. Discount Type *
                    </label>
                    <select
                      value={discountType}
                      onChange={(e) =>
                        setDiscountType(e.target.value as "PERCENTAGE" | "FIXED")
                      }
                      className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-[#0f172a]"
                    >
                      <option value="PERCENTAGE">Percentage (% off)</option>
                      <option value="FIXED">Fixed Amount (₦ off)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      3. {discountType === "PERCENTAGE" ? "Percent Off (%) *" : "Amount Off (₦) *"}
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      required
                      placeholder={discountType === "PERCENTAGE" ? "10" : "2,000"}
                      value={discountValue}
                      onChange={(e) => {
                        if (discountType === "PERCENTAGE") {
                          const digits = e.target.value.replace(/\D/g, "");
                          setDiscountValue(
                            digits ? String(Math.min(100, Number(digits))) : ""
                          );
                        } else {
                          setDiscountValue(formatNumberInput(e.target.value));
                        }
                      }}
                      className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-[#0f172a]"
                    />
                  </div>
                </div>

                {/* Live Plain-English Summary */}
                {isPromoValid && (
                  <p className="text-xs text-[#2e1065] bg-[#f5f3ff] border border-[#2e1065]/15 rounded-xl px-3 py-2 font-medium">
                    Customers who type <strong className="font-mono">{promoCode.trim()}</strong> at checkout get{" "}
                    <strong>
                      {discountType === "PERCENTAGE"
                        ? `${parsedDiscountValue}% off`
                        : `${formatCurrency(parsedDiscountValue)} off`}
                    </strong>{" "}
                    their items
                    {minOrderAmount ? ` on orders of ${formatCurrency(parseNumberInput(minOrderAmount))}+` : ""}.
                  </p>
                )}

                {/* Collapsible Optional Rules */}
                <div>
                  <button
                    type="button"
                    onClick={() => setShowOptionalRules((v) => !v)}
                    className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 hover:text-[#2e1065] cursor-pointer"
                  >
                    {showOptionalRules ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                    <span>Optional limits (minimum spend, max uses, end date)</span>
                  </button>

                  {showOptionalRules && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Min Order (₦)
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          placeholder="e.g. 10,000"
                          value={minOrderAmount}
                          onChange={(e) =>
                            setMinOrderAmount(formatNumberInput(e.target.value))
                          }
                          className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-[#0f172a]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Max People Who Can Use It
                        </label>
                        <input
                          type="number"
                          min={1}
                          placeholder="Unlimited"
                          value={maxUses}
                          onChange={(e) => setMaxUses(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-[#0f172a]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Stops Working After
                        </label>
                        <input
                          type="date"
                          value={expiresAt}
                          onChange={(e) => setExpiresAt(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-[#0f172a]"
                        />
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex justify-end">
                  <Button
                    type="submit"
                    size="sm"
                    disabled={creatingPromo || !isPromoValid}
                  >
                    {creatingPromo ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Plus className="w-3.5 h-3.5" />
                    )}
                    <span>Create Discount Code</span>
                  </Button>
                </div>
              </form>

              {promos.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-6">
                  No discount codes yet. Tap a template above to create your first one in seconds.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden">
                  {promos.map((p) => (
                    <div
                      key={p.id}
                      className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-[#0f172a]">
                            {p.code}
                          </span>
                          <span className="text-[11px] font-semibold text-[#2e1065] bg-[#2e1065]/10 px-2 py-0.5 rounded">
                            {p.discountType === "PERCENTAGE"
                              ? `${Number(p.discountValue)}% OFF`
                              : `${formatCurrency(p.discountValue)} OFF`}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Used {p.usedCount}
                          {p.maxUses ? ` / ${p.maxUses}` : ""} times
                          {p.minOrderAmount
                            ? ` • Min ${formatCurrency(p.minOrderAmount)}`
                            : ""}
                        </p>
                      </div>

                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => handleCopyPromoShare(p)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-semibold text-[#0f172a] cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                          <span>Copy Share Text</span>
                        </button>
                        <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={p.isActive}
                            onChange={() => handleTogglePromo(p)}
                            className="accent-[#2e1065] cursor-pointer"
                          />
                          <span>{p.isActive ? "Active" : "Paused"}</span>
                        </label>
                        <button
                          type="button"
                          onClick={() => handleDeletePromo(p.id)}
                          className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                          aria-label={`Delete ${p.code}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
