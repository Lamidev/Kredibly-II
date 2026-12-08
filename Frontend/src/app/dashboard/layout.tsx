"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft, Bell, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { formatCurrency, getMerchantOrderAmount } from "@/lib/utils";
import {
  areSaleAlertsEnabled,
  playSaleChime,
  setSaleAlertsEnabled,
  subscribeMerchantPush,
} from "@/lib/notifications";
import { useAuthStore } from "@/store/useAuthStore";
import { AdminSidebar } from "@/components/dashboard/AdminSidebar";
import { AdminHeader } from "@/components/dashboard/AdminHeader";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { isAuthenticated, user, initialize, updateStore } = useAuthStore();
  const [openSidebar, setOpenSidebar] = useState(false);
  const [checking, setChecking] = useState(true);
  const [pushBannerMode, setPushBannerMode] = useState<"hidden" | "enable" | "ios_pwa">("hidden");
  const seenPaidIdsRef = useRef<Set<string> | null>(null);

  useEffect(() => {
    initialize();
    const token =
      typeof window !== "undefined"
        ? localStorage.getItem("kredibly_auth_token")
        : null;
    if (!token) {
      router.replace("/login");
      return;
    }

    let cancelled = false;
    api
      .get("/auth/me")
      .then((res) => {
        if (cancelled) return;
        const primaryStore = res.data?.data?.stores?.[0];
        if (primaryStore) updateStore(primaryStore);
        setChecking(false);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err?.response?.status === 401 || err?.response?.status === 403) {
          localStorage.removeItem("kredibly_auth_token");
          router.replace("/login");
        } else {
          // Transient network error: allow shell to render so offline/retry states still work
          setChecking(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [initialize, router, updateStore]);

  // Show prompt banner when browser notifications haven't been activated yet
  useEffect(() => {
    if (checking || typeof window === "undefined") return;
    if (localStorage.getItem("kredibly_merchant_push_banner_dismissed") === "1") return;
    const ua = window.navigator.userAgent || "";
    const isIos = /iPad|iPhone|iPod/.test(ua);
    const isStandalone =
      window.matchMedia?.("(display-mode: standalone)").matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;

    if (isIos && !isStandalone) {
      setPushBannerMode("ios_pwa");
      return;
    }

    if ("Notification" in window && Notification.permission === "default") {
      setPushBannerMode("enable");
    }
  }, [checking]);

  const handleActivateAlertsFromBanner = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    try {
      const perm = await Notification.requestPermission();
      if (perm === "granted") {
        setSaleAlertsEnabled(true);
        playSaleChime();
        await subscribeMerchantPush();
        api.post("/store/push-test").catch(() => {});
        setPushBannerMode("hidden");
        toast.success("Alerts enabled!");
      } else if (perm === "denied") {
        setPushBannerMode("hidden");
        toast.error("Notifications blocked in browser settings.");
      }
    } catch {
      // ignore
    }
  };

  // Poll for newly paid orders while merchant is in the dashboard (alerts auto-ON unless muted)
  useEffect(() => {
    if (checking) return;
    if (areSaleAlertsEnabled()) {
      subscribeMerchantPush();
    }

    const checkNewPaidOrders = async () => {
      try {
        const res = await api.get("/orders");
        const orders: any[] = res.data?.data || [];
        const paidOrders = orders.filter((o) => o.paymentStatus === "PAID");

        if (seenPaidIdsRef.current === null) {
          seenPaidIdsRef.current = new Set(paidOrders.map((o) => o.id));
          return;
        }

        const freshOrders = paidOrders.filter(
          (o) => !seenPaidIdsRef.current!.has(o.id)
        );

        if (freshOrders.length > 0) {
          freshOrders.forEach((o) => seenPaidIdsRef.current!.add(o.id));

          if (areSaleAlertsEnabled()) {
            playSaleChime();
            const latest = freshOrders[0];
            const amountText = formatCurrency(getMerchantOrderAmount(latest));
            const buyerName = latest.customer?.fullName || "a customer";

            toast.success(`New Paid Order #${latest.orderNumber}`, {
              description: `${amountText} from ${buyerName}`,
              action: {
                label: "View",
                onClick: () => router.push("/dashboard/orders"),
              },
            });

            if (
              typeof window !== "undefined" &&
              "Notification" in window &&
              Notification.permission === "granted"
            ) {
              new Notification(`New Paid Order #${latest.orderNumber}`, {
                body: `${amountText} from ${buyerName}`,
              });
            }
          }
        }
      } catch {
        // silent poll
      }
    };

    checkNewPaidOrders();
    const interval = setInterval(checkNewPaidOrders, 15000);
    return () => clearInterval(interval);
  }, [checking, router]);

  if (checking || (!isAuthenticated && !user)) {
    return (
      <div className="min-h-screen bg-[#FAF9F5] flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-[#2e1065]" />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen w-full max-w-[100vw] overflow-x-clip bg-[#FAF9F5] text-[#0f172a]">
      <AdminSidebar open={openSidebar} setOpen={setOpenSidebar} />
      <div className="flex flex-1 flex-col min-w-0">
        <AdminHeader setOpen={setOpenSidebar} />
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto overflow-x-hidden">
          {pushBannerMode !== "hidden" && (
            <div className="mb-4 rounded-xl border border-[#2e1065]/20 bg-white px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
              <div className="flex items-center gap-2.5 text-xs text-[#0f172a]">
                <Bell className="w-4 h-4 text-[#2e1065] shrink-0" />
                {pushBannerMode === "ios_pwa" ? (
                  <span>
                    Add <strong>Kredibly</strong> to your iPhone Home Screen (<strong>Share → Add to Home Screen</strong>) to receive instant order &amp; payout push alerts.
                  </span>
                ) : (
                  <span>
                    Turn on <strong>Instant Order &amp; Payout Alerts</strong> so your phone or browser notifies you immediately when a customer pays.
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {pushBannerMode === "enable" && (
                  <button
                    type="button"
                    onClick={handleActivateAlertsFromBanner}
                    className="px-3 py-1.5 rounded-lg bg-[#2e1065] hover:bg-[#3b0764] text-white text-xs font-semibold cursor-pointer"
                  >
                    Enable Alerts
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    localStorage.setItem("kredibly_merchant_push_banner_dismissed", "1");
                    setPushBannerMode("hidden");
                  }}
                  aria-label="Dismiss"
                  className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
          {pathname !== "/dashboard" && (
            <div className="mb-4">
              <Link
                href="/dashboard"
                onClick={(e) => {
                  if (
                    pathname === "/dashboard/settings" &&
                    typeof window !== "undefined" &&
                    (window as unknown as { __krediblyUnsavedSettings?: boolean })
                      .__krediblyUnsavedSettings
                  ) {
                    e.preventDefault();
                    window.dispatchEvent(new Event("kredibly-confirm-leave-settings"));
                  }
                }}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#2e1065] transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Return to Overview</span>
              </Link>
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
