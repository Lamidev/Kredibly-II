"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { formatCurrency } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { RefreshCw, Loader2 } from "lucide-react";

interface AdminTransaction {
  id: string;
  amount: number | string;
  platformFee: number | string;
  netAmount: number | string;
  type: string;
  status: string;
  reference: string;
  createdAt: string;
  wallet: {
    store: {
      name: string;
      slug: string;
      bankName?: string | null;
      accountNumber?: string | null;
    };
  };
}

interface PayoutReconciliation {
  paystackBalance: number | null;
  totalMerchantAvailable: number;
  totalMerchantPending: number;
  totalOwedToMerchants: number;
  safePlatformBuffer: number | null;
  totalSalesFeeProfit?: number;
}

export default function AdminPayoutsPage() {
  const [txs, setTxs] = useState<AdminTransaction[]>([]);
  const [reconciliation, setReconciliation] = useState<PayoutReconciliation | null>(null);
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState("ALL");

  const fetchPayouts = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/admin/payouts?type=${typeFilter}`);
      setTxs(res.data.data || []);
      setReconciliation(res.data.reconciliation || null);
    } catch {
      toast.error("Failed to load payouts.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPayouts();
  }, [typeFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0f172a] tracking-tight">
            Payouts &amp; Financial Ledger
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Track Paystack balance vs. merchant wallet liability and bank withdrawals.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={fetchPayouts}>
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </Button>
      </div>

      {reconciliation && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <Card className="p-4 space-y-1 bg-white">
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
              Live Paystack Balance
            </p>
            <p className="font-mono text-xl font-extrabold text-[#0f172a]">
              {reconciliation.paystackBalance !== null
                ? formatCurrency(reconciliation.paystackBalance)
                : "Unavailable"}
            </p>
            <p className="text-[11px] text-slate-500">Spendable NGN in Paystack</p>
          </Card>

          <Card className="p-4 space-y-1 bg-white">
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
              Total Owed to Merchants
            </p>
            <p className="font-mono text-xl font-extrabold text-[#2e1065]">
              {formatCurrency(reconciliation.totalOwedToMerchants)}
            </p>
            <p className="text-[11px] text-slate-500">
              Available {formatCurrency(reconciliation.totalMerchantAvailable)} · Pending{" "}
              {formatCurrency(reconciliation.totalMerchantPending)}
            </p>
          </Card>

          <Card className="p-4 space-y-1 bg-white">
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
              Kredibly Profit (Available)
            </p>
            <p
              className={`font-mono text-xl font-extrabold ${
                reconciliation.safePlatformBuffer !== null &&
                reconciliation.safePlatformBuffer < 0
                  ? "text-rose-600"
                  : "text-emerald-700"
              }`}
            >
              {reconciliation.safePlatformBuffer !== null
                ? formatCurrency(reconciliation.safePlatformBuffer)
                : "—"}
            </p>
            <p className="text-[11px] text-slate-500">
              Free-plan fee profit in Paystack
              {reconciliation.totalSalesFeeProfit !== undefined
                ? ` · All-time: ${formatCurrency(reconciliation.totalSalesFeeProfit)}`
                : ""}
            </p>
          </Card>

          <Card className="p-4 space-y-1 bg-white">
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
              Pending Payouts (Next Day)
            </p>
            <p className="font-mono text-xl font-extrabold text-amber-700">
              {formatCurrency(reconciliation.totalMerchantPending)}
            </p>
            <p className="text-[11px] text-slate-500">
              Clears daily at 8:00 AM
            </p>
          </Card>
        </div>
      )}

      <div className="flex items-center gap-1.5 flex-wrap">
        {["ALL", "SALE", "WITHDRAWAL", "REFUND"].map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTypeFilter(t)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              typeFilter === t
                ? "bg-[#2e1065] text-white"
                : "bg-white border border-slate-200 text-slate-600 hover:text-[#0f172a]"
            }`}
          >
            {t === "ALL" ? "All Transactions" : t}
          </button>
        ))}
      </div>

      <Card className="overflow-x-auto">
        {loading ? (
          <div className="py-16 flex justify-center">
            <Loader2 className="w-6 h-6 animate-spin text-[#2e1065]" />
          </div>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-100 text-[10px] font-bold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3">Reference</th>
                <th className="px-5 py-3">Store</th>
                <th className="px-5 py-3">Type</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Gross</th>
                <th className="px-5 py-3 text-right">Fee</th>
                <th className="px-5 py-3 text-right">Net</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {txs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-slate-500">
                    No transactions recorded yet.
                  </td>
                </tr>
              ) : (
                txs.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50/60">
                    <td className="px-5 py-3.5 font-mono text-[11px] font-semibold text-[#0f172a]">
                      {tx.reference}
                    </td>
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-[#0f172a]">
                        {tx.wallet?.store?.name}
                      </p>
                      {tx.type === "WITHDRAWAL" &&
                        tx.wallet?.store?.bankName && (
                          <p className="text-[11px] text-slate-500">
                            {tx.wallet.store.bankName} •{" "}
                            {tx.wallet.store.accountNumber}
                          </p>
                        )}
                    </td>
                    <td className="px-5 py-3.5">
                      <Badge variant="secondary">{tx.type}</Badge>
                    </td>
                    <td className="px-5 py-3.5">
                      <Badge
                        variant={
                          tx.status === "COMPLETED" ? "success" : "warning"
                        }
                      >
                        {tx.status}
                      </Badge>
                    </td>
                    <td className="px-5 py-3.5 text-right font-medium text-[#0f172a]">
                      {formatCurrency(tx.amount)}
                    </td>
                    <td className="px-5 py-3.5 text-right text-slate-500">
                      {formatCurrency(tx.platformFee)}
                    </td>
                    <td className="px-5 py-3.5 text-right font-bold text-[#0f172a]">
                      {formatCurrency(tx.netAmount)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
