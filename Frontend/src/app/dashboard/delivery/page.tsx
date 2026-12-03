"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { formatCurrency, formatNumberInput, parseNumberInput } from "@/lib/utils";
import {
  ShippingConfig,
  calculateClientShippingFee,
} from "@/types/storefront";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Truck,
  Plus,
  Loader2,
  Save,
  RotateCcw,
  X,
  CheckCircle2,
  Gift,
} from "lucide-react";

const NIGERIAN_STATES = [
  "Lagos",
  "Abuja FCT",
  "Rivers",
  "Oyo",
  "Ogun",
  "Kano",
  "Enugu",
  "Edo",
  "Delta",
  "Kaduna",
  "Anambra",
  "Cross River",
  "Akwa Ibom",
  "Abia",
  "Adamawa",
  "Bauchi",
  "Bayelsa",
  "Benue",
  "Borno",
  "Ebonyi",
  "Ekiti",
  "Gombe",
  "Imo",
  "Jigawa",
  "Katsina",
  "Kebbi",
  "Kogi",
  "Kwara",
  "Nasarawa",
  "Niger",
  "Ondo",
  "Osun",
  "Plateau",
  "Sokoto",
  "Taraba",
  "Yobe",
  "Zamfara",
];

const QUICK_POPULAR_STATES = ["Lagos", "Abuja FCT", "Rivers", "Ogun", "Oyo"];

type DeliveryMode = "FLAT" | "STATE" | "FREE";

const DEFAULT_SHIPPING: ShippingConfig = {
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

function detectMode(cfg: ShippingConfig): DeliveryMode {
  if (
    cfg.freeDeliveryEnabled &&
    cfg.freeDeliveryScope === "ALL" &&
    (!cfg.freeDeliveryMinOrder || Number(cfg.freeDeliveryMinOrder) <= 0)
  ) {
    return "FREE";
  }
  if (cfg.stateRates && Object.keys(cfg.stateRates).length > 0) {
    return "STATE";
  }
  return "FLAT";
}

export default function DeliverySettingsPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [shipping, setShipping] = useState<ShippingConfig>(DEFAULT_SHIPPING);
  const [initialShipping, setInitialShipping] =
    useState<ShippingConfig>(DEFAULT_SHIPPING);
  const [mode, setMode] = useState<DeliveryMode>("FLAT");

  const [newStateName, setNewStateName] = useState("Lagos");
  const [newStateFee, setNewStateFee] = useState("");

  // Live "What Buyer Sees" tester
  const [testState, setTestState] = useState("Lagos");
  const [testSubtotal, setTestSubtotal] = useState("25,000");

  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const res = await api.get("/store/settings");
        const cfg = res.data.data?.shippingConfig;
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
          setShipping(loaded);
          setInitialShipping(loaded);
          setMode(detectMode(loaded));
        }
      } catch (err: any) {
        if (err.response?.status === 401) {
          router.push("/login");
        } else {
          toast.error("Failed to load delivery settings.");
        }
      } finally {
        setLoading(false);
      }
    };

    fetchSettings();
  }, [router]);

  const hasChanges =
    JSON.stringify(shipping) !== JSON.stringify(initialShipping);

  const handleSelectMode = (nextMode: DeliveryMode) => {
    setMode(nextMode);
    if (nextMode === "FREE") {
      setShipping((prev) => ({
        ...prev,
        defaultFee: 0,
        stateRates: {},
        freeDeliveryEnabled: true,
        freeDeliveryScope: "ALL",
        freeDeliveryStates: [],
        freeDeliveryMinOrder: null,
      }));
    } else if (nextMode === "FLAT") {
      setShipping((prev) => ({
        ...prev,
        stateRates: {},
        freeDeliveryEnabled:
          prev.freeDeliveryEnabled && prev.freeDeliveryScope === "ALL" && !prev.freeDeliveryMinOrder
            ? false
            : prev.freeDeliveryEnabled,
      }));
    } else {
      setShipping((prev) => ({
        ...prev,
        freeDeliveryEnabled:
          prev.freeDeliveryEnabled && prev.freeDeliveryScope === "ALL" && !prev.freeDeliveryMinOrder
            ? false
            : prev.freeDeliveryEnabled,
      }));
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.put("/store/settings", { shippingConfig: shipping });
      setInitialShipping(shipping);
      toast.success("Delivery prices saved!");
    } catch (err: any) {
      toast.error(
        err.response?.data?.message || "Failed to save delivery settings."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDiscard = () => {
    setShipping(initialShipping);
    setMode(detectMode(initialShipping));
  };

  const toggleFreeState = (st: string) => {
    setShipping((prev) => {
      const exists = prev.freeDeliveryStates.includes(st);
      return {
        ...prev,
        freeDeliveryStates: exists
          ? prev.freeDeliveryStates.filter((s) => s !== st)
          : [...prev.freeDeliveryStates, st],
      };
    });
  };

  const handleAddStateRate = () => {
    const fee = parseNumberInput(newStateFee);
    if (!newStateName || !newStateFee.trim() || Number.isNaN(fee) || fee < 0) {
      toast.error("Enter a valid delivery fee.");
      return;
    }
    setShipping((prev) => ({
      ...prev,
      stateRates: { ...prev.stateRates, [newStateName]: fee },
    }));
    setNewStateFee("");
  };

  const handleRemoveStateRate = (st: string) => {
    setShipping((prev) => {
      const next = { ...prev.stateRates };
      delete next[st];
      return { ...prev, stateRates: next };
    });
  };

  const simulatedFee = calculateClientShippingFee(
    shipping,
    testState,
    parseNumberInput(testSubtotal) || 0
  );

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
          Delivery Prices
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          Choose how much shoppers pay for delivery at checkout. Takes under 1 minute.
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Step 1: Pick Delivery Style */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-[#2e1065]/10 flex items-center justify-center text-[#2e1065]">
                <Truck className="w-4 h-4" />
              </div>
              <div>
                <CardTitle>How do you charge for delivery?</CardTitle>
                <CardDescription>
                  Pick the option that best fits how you dispatch orders.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                {
                  id: "FLAT" as const,
                  title: "Same Fee Everywhere",
                  desc: "One simple delivery price for all states.",
                },
                {
                  id: "STATE" as const,
                  title: "By State / City",
                  desc: "e.g. ₦2,500 in Lagos, ₦5,000 outside Lagos.",
                },
                {
                  id: "FREE" as const,
                  title: "Free Delivery",
                  desc: "₦0 delivery on every order nationwide.",
                },
              ].map((opt) => {
                const active = mode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleSelectMode(opt.id)}
                    className={`p-4 rounded-2xl border text-left transition cursor-pointer flex flex-col justify-between gap-2 ${
                      active
                        ? "border-[#2e1065] bg-[#f5f3ff] ring-1 ring-[#2e1065]/20"
                        : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs sm:text-sm font-bold text-[#0f172a]">
                        {opt.title}
                      </span>
                      {active && (
                        <CheckCircle2 className="w-4 h-4 text-[#2e1065] shrink-0" />
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      {opt.desc}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Mode 1: Flat Fee */}
            {mode === "FLAT" && (
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 max-w-sm">
                <label className="block text-xs font-bold text-[#0f172a]">
                  Delivery Fee Nationwide (₦)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={formatNumberInput(shipping.defaultFee)}
                  onChange={(e) =>
                    setShipping({
                      ...shipping,
                      defaultFee: parseNumberInput(e.target.value),
                    })
                  }
                  placeholder="e.g. 3,500"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm font-semibold text-[#0f172a] focus:outline-none focus:border-[#2e1065]"
                />
                <p className="text-[11px] text-slate-500">
                  Leave as 0 if delivery is free or handled separately.
                </p>
              </div>
            )}

            {/* Mode 2: State-by-State */}
            {mode === "STATE" && (
              <div className="space-y-5">
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                  <div>
                    <p className="text-xs font-bold text-[#0f172a]">
                      1. Special State Prices
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Tap a quick state or pick any state, enter the delivery price, and click Add.
                    </p>
                  </div>

                  {/* Quick popular state pills */}
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[11px] text-slate-500">Popular:</span>
                    {QUICK_POPULAR_STATES.map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setNewStateName(st)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition cursor-pointer ${
                          newStateName === st
                            ? "bg-[#2e1065] border-[#2e1065] text-white"
                            : "bg-white border-slate-200 text-slate-600 hover:border-[#2e1065]"
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <select
                      value={newStateName}
                      onChange={(e) => setNewStateName(e.target.value)}
                      className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-[#0f172a]"
                    >
                      {NIGERIAN_STATES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      inputMode="numeric"
                      placeholder="Price (₦) e.g. 2,500"
                      value={newStateFee}
                      onChange={(e) =>
                        setNewStateFee(formatNumberInput(e.target.value))
                      }
                      className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-[#0f172a] w-full sm:w-44"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleAddStateRate}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add State</span>
                    </Button>
                  </div>

                  {Object.keys(shipping.stateRates).length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {Object.entries(shipping.stateRates).map(([st, fee]) => (
                        <span
                          key={st}
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-slate-200 text-xs font-semibold text-[#0f172a]"
                        >
                          <span>
                            {st}: {formatCurrency(fee)}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveStateRate(st)}
                            className="text-slate-400 hover:text-red-600 cursor-pointer"
                            aria-label={`Remove ${st}`}
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 max-w-sm">
                  <label className="block text-xs font-bold text-[#0f172a]">
                    2. All Other States Fee (₦)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={formatNumberInput(shipping.defaultFee)}
                    onChange={(e) =>
                      setShipping({
                        ...shipping,
                        defaultFee: parseNumberInput(e.target.value),
                      })
                    }
                    placeholder="e.g. 5,000"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm font-semibold text-[#0f172a] focus:outline-none focus:border-[#2e1065]"
                  />
                  <p className="text-[11px] text-slate-500">
                    Used for any state you didn&apos;t list above.
                  </p>
                </div>
              </div>
            )}

            {/* Mode 3: Free Everywhere confirmation */}
            {mode === "FREE" && (
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2.5">
                <Gift className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>
                  Shoppers pay <strong>₦0 delivery</strong> anywhere in Nigeria — great for boosting checkout conversion!
                </span>
              </div>
            )}

            {/* Optional Bonus Free Delivery Rule (for FLAT or STATE modes) */}
            {mode !== "FREE" && (
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-4">
                <label className="flex items-center justify-between cursor-pointer gap-4">
                  <div>
                    <p className="text-xs font-bold text-[#0f172a]">
                      Bonus: Make Delivery FREE Above an Order Amount (Optional)
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Encourage bigger orders (e.g. free delivery when a shopper spends ₦50,000+).
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={shipping.freeDeliveryEnabled}
                    onChange={(e) =>
                      setShipping({
                        ...shipping,
                        freeDeliveryEnabled: e.target.checked,
                      })
                    }
                    className="w-4 h-4 accent-[#2e1065] cursor-pointer shrink-0"
                  />
                </label>

                {shipping.freeDeliveryEnabled && (
                  <div className="pt-3 border-t border-slate-200 space-y-4">
                    <div className="max-w-xs">
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Minimum Order for Free Delivery (₦)
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        placeholder="e.g. 50,000 (blank = any order)"
                        value={
                          shipping.freeDeliveryMinOrder
                            ? formatNumberInput(shipping.freeDeliveryMinOrder)
                            : ""
                        }
                        onChange={(e) => {
                          const v = parseNumberInput(e.target.value);
                          setShipping({
                            ...shipping,
                            freeDeliveryMinOrder: e.target.value.trim() ? v : null,
                          });
                        }}
                        className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-[#0f172a] focus:outline-none focus:border-[#2e1065]"
                      />
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setShipping({ ...shipping, freeDeliveryScope: "ALL" })
                        }
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                          shipping.freeDeliveryScope === "ALL"
                            ? "bg-[#2e1065] border-[#2e1065] text-white"
                            : "bg-white border-slate-200 text-slate-700"
                        }`}
                      >
                        All States (Nationwide)
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setShipping({
                            ...shipping,
                            freeDeliveryScope: "SELECTED",
                          })
                        }
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                          shipping.freeDeliveryScope === "SELECTED"
                            ? "bg-[#2e1065] border-[#2e1065] text-white"
                            : "bg-white border-slate-200 text-slate-700"
                        }`}
                      >
                        Selected States Only
                      </button>
                    </div>

                    {shipping.freeDeliveryScope === "SELECTED" && (
                      <div>
                        <p className="text-[11px] font-semibold text-slate-600 mb-2">
                          Tap states where delivery becomes FREE:
                        </p>
                        <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto p-2.5 bg-white rounded-xl border border-slate-200">
                          {NIGERIAN_STATES.map((st) => {
                            const active =
                              shipping.freeDeliveryStates.includes(st);
                            return (
                              <button
                                key={st}
                                type="button"
                                onClick={() => toggleFreeState(st)}
                                className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition cursor-pointer ${
                                  active
                                    ? "bg-[#2e1065] border-[#2e1065] text-white"
                                    : "bg-slate-50 border-slate-200 text-slate-600 hover:border-slate-300"
                                }`}
                              >
                                {st}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Live Buyer Fee Simulator */}
            <div className="p-4 rounded-2xl bg-[#fafaf8] border border-slate-200 space-y-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Check What Your Buyer Will Pay
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end text-xs text-[#0f172a]">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Buyer State
                  </label>
                  <select
                    value={testState}
                    onChange={(e) => setTestState(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 font-semibold"
                  >
                    {NIGERIAN_STATES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Order Total (₦)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={testSubtotal}
                    onChange={(e) =>
                      setTestSubtotal(formatNumberInput(e.target.value))
                    }
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 font-mono font-semibold"
                  />
                </div>
                <div className="flex items-center justify-between sm:justify-center gap-2 px-3 py-2 rounded-xl bg-[#2e1065] text-white font-mono font-bold">
                  <span className="text-[11px] font-sans font-medium opacity-85">
                    Delivery:
                  </span>
                  <span>
                    {simulatedFee === 0 ? "FREE (₦0)" : formatCurrency(simulatedFee)}
                  </span>
                </div>
              </div>
            </div>

            {hasChanges && (
              <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-in fade-in">
                <p className="text-xs font-medium text-slate-600">
                  You have unsaved delivery changes.
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleDiscard}
                    disabled={saving}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Discard</span>
                  </Button>
                  <Button type="submit" size="sm" disabled={saving}>
                    {saving ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5" />
                    )}
                    <span>Save Delivery Prices</span>
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </form>
    </div>
  );
}
