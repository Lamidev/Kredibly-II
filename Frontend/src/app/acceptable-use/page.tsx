import { LegalLayout } from "@/components/LegalLayout";

export const metadata = {
  title: "Acceptable Use Policy | Kredibly",
  description:
    "Official Acceptable Use Policy (AUP) governing permitted commerce, prohibited products, vendor KYC, and compliance enforcement on Kredibly.",
};

export default function AcceptableUsePolicyPage() {
  return (
    <LegalLayout
      title="Acceptable Use Policy"
      subtitle="Standards governing lawful commerce, prohibited goods and services, vendor verification, and enforcement across all Kredibly storefronts."
      lastUpdated="December 12, 2026"
    >
      <div className="space-y-8">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-[#090D16] mb-3">
            1. Purpose &amp; Scope
          </h2>
          <p className="text-sm leading-relaxed text-[#525B6C]">
            This Acceptable Use Policy (&ldquo;AUP&rdquo;) applies to every merchant, store administrator, and user operating a storefront hosted by <strong>Akinbyte Technologies Limited (RC: 9466327)</strong> on <strong>Kredibly</strong> (<code className="text-xs bg-[#F3F4EF] px-1.5 py-0.5 rounded text-[#2e1065]">usekredibly.com</code> and <code className="text-xs bg-[#F3F4EF] px-1.5 py-0.5 rounded text-[#2e1065]">*.kredibly.shop</code>). It forms an integral part of our Terms of Service and aligns with Nigerian law (including CBN payment regulations, FCCPA, NDPA, and NAFDAC rules) and the acceptable use requirements of our regulated payment partners.
          </p>
        </div>

        <hr className="border-[#DADDD4]" />

        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-[#090D16] mb-3">
            2. Strictly Prohibited Products &amp; Services
          </h2>
          <p className="text-sm leading-relaxed text-[#525B6C]">
            Merchants may not list, advertise, accept payment for, or distribute any of the following on Kredibly:
          </p>
          <ul className="list-disc pl-5 mt-3 space-y-2 text-sm text-[#525B6C]">
            <li>
              <strong>Illegal &amp; Controlled Substances:</strong> Narcotics, illicit drugs, controlled substances, drug paraphernalia, prescription-only medicines, or unregistered pharmaceuticals and herbal remedies lacking NAFDAC approval.
            </li>
            <li>
              <strong>Counterfeit &amp; Infringing Goods:</strong> Counterfeit luxury items, knock-offs, pirated software/media, or goods infringing third-party trademarks, copyrights, or intellectual property rights.
            </li>
            <li>
              <strong>Weapons &amp; Hazardous Materials:</strong> Firearms, ammunition, explosives, knives marketed as weapons, tactical military gear, fireworks, or toxic/flammable chemicals.
            </li>
            <li>
              <strong>Unregulated Financial Schemes:</strong> Ponzi or pyramid schemes, multi-level marketing (MLM) buy-ins, unregulated forex/binary options, unlicensed cryptocurrency exchanges or tokens, money laundering, or debt collection.
            </li>
            <li>
              <strong>Gambling &amp; Lotteries:</strong> Unlicensed sports betting, raffles, lotteries, casino chips, or games of chance.
            </li>
            <li>
              <strong>Adult &amp; Harmful Content:</strong> Pornography, sexually explicit goods or services, escort services, hate speech, or content promoting violence, harassment, or self-harm.
            </li>
            <li>
              <strong>Stolen Property &amp; Fraudulent Devices:</strong> Stolen electronics/phones, card skimmers, fake identity documents, or tools designed to bypass security controls.
            </li>
          </ul>
        </div>

        <hr className="border-[#DADDD4]" />

        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-[#090D16] mb-3">
            3. Prohibited Platform &amp; Payment Conduct
          </h2>
          <ul className="list-disc pl-5 space-y-2 text-sm text-[#525B6C]">
            <li>
              <strong>No Payment Aggregation or Third-Party Processing:</strong> Merchants may only accept payments for genuine goods or services sold directly through their own Kredibly storefront. Processing payments on behalf of unrelated third parties is strictly prohibited.
            </li>
            <li>
              <strong>No Self-Funding or Card Testing:</strong> Using a storefront to process transactions on your own cards, test stolen card details, or conduct cash-advance transactions is strictly prohibited.
            </li>
            <li>
              <strong>Accurate Fulfillment &amp; Pricing:</strong> Merchants must accurately describe items, display honest prices, and fulfill paid orders promptly. Repeated non-delivery or deceptive listings violate this AUP.
            </li>
            <li>
              <strong>Account &amp; Identity Integrity:</strong> Providing false identity details, forged KYC documents, disposable email addresses, or unauthorized bank accounts is grounds for immediate termination.
            </li>
          </ul>
        </div>

        <hr className="border-[#DADDD4]" />

        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-[#090D16] mb-3">
            4. Vendor KYC, Payout Controls &amp; Monitoring
          </h2>
          <p className="text-sm leading-relaxed text-[#525B6C]">
            To maintain a trusted commerce ecosystem and prevent financial crime, Kredibly enforces layered merchant due diligence:
          </p>
          <ul className="list-disc pl-5 mt-3 space-y-2 text-sm text-[#525B6C]">
            <li>
              <strong>Verified Contact &amp; Bank Resolution:</strong> Every merchant verifies their email address via OTP and links a Nigerian bank account verified server-side via NUBAN account resolution. Bank changes require email OTP and trigger an automatic 24-hour payout security hold whenever the resolved account name does not match the merchant&apos;s verified identity.
            </li>
            <li>
              <strong>Government ID Verification (NIN / BVN):</strong> Merchants crossing ₦50,000 in cumulative payouts must complete automated NIN or BVN identity verification before further payouts are released.
            </li>
            <li>
              <strong>Ongoing Review:</strong> Kredibly continuously monitors storefronts, order patterns, and customer dispute rates and may request additional business documentation (e.g., CAC registration or supplier invoices) at any time.
            </li>
          </ul>
        </div>

        <hr className="border-[#DADDD4]" />

        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-[#090D16] mb-3">
            5. Customer Disputes &amp; Chargeback Cooperation
          </h2>
          <p className="text-sm leading-relaxed text-[#525B6C]">
            Merchants are responsible for resolving buyer inquiries promptly and cooperating with Kredibly Support and our payment partners during any order dispute or bank chargeback. Upon receiving a dispute, Kredibly may request proof of dispatch/delivery (waybill, courier receipt, or buyer confirmation) and temporarily hold pending payouts until the matter is resolved.
          </p>
        </div>

        <hr className="border-[#DADDD4]" />

        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-[#090D16] mb-3">
            6. Enforcement &amp; Reporting Violations
          </h2>
          <p className="text-sm leading-relaxed text-[#525B6C]">
            Violations of this Acceptable Use Policy may result in immediate product removal, temporary payout holds, storefront suspension, permanent account termination, and reporting to our payment partners or Nigerian law enforcement where required by law.
          </p>
          <div className="mt-4 p-4 rounded-xl bg-[#FAF9F5] border border-[#DADDD4] text-xs font-mono text-[#525B6C] space-y-1">
            <p><strong>Entity:</strong> Akinbyte Technologies Limited (RC: 9466327)</p>
            <p><strong>Compliance &amp; Abuse Reports:</strong> compliance@usekredibly.com</p>
            <p><strong>Customer &amp; Merchant Support:</strong> support@usekredibly.com</p>
            <p><strong>Jurisdiction:</strong> Lagos, Nigeria</p>
          </div>
        </div>
      </div>
    </LegalLayout>
  );
}
