"use client";
import * as React from "react";
import { toUserError } from "@/lib/api";
import { AlertCircle, CheckCircle2, Clock3, FileText, MapPin, Phone, RefreshCw, ShieldCheck } from "lucide-react";
import ModalBase from "./ModalBase";
import Lightbox from "./PhotoLightbox";
import type { Merchant } from "@/lib/merchants";
import { reviewMerchantDocument } from "@/lib/merchants";

const imageSlots = [
  ["MERCHANT_BUSINESS_LOGO", "Business Logo"],
  ["MERCHANT_STOREFRONT", "Storefront"],
  ["MERCHANT_INTERIOR", "Interior"],
  ["MERCHANT_EQUIPMENT", "Equipment"],
  ["MERCHANT_FINISHED_LAUNDRY", "Finished Laundry"],
] as const;

const serviceLabels: Record<string, string> = {
  WASH: "Wash",
  IRON: "Iron",
  WASH_AND_IRON: "Wash and iron",
  STEAM_WASH: "Steam wash",
  STARCH: "Starch",
  SHOE_CLEANING: "Shoe cleaning",
};

function DocTile({ url, label, onOpen }: { url?: string; label: string; onOpen: (url: string) => void }) {
  if (!url) return <div className="flex h-36 items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 text-sm text-slate-500">No file submitted</div>;
  if (/\.pdf(?:[?#]|$)/i.test(url)) return <a href={url} target="_blank" rel="noreferrer" className="flex h-36 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 text-sm font-semibold text-[#071D59] hover:bg-[#EDF3FF]"><FileText className="h-5 w-5" aria-hidden="true" />Open {label} PDF</a>;
  return <button className="relative h-36 w-full overflow-hidden rounded-xl bg-slate-100 focus:outline-none focus:ring-2 focus:ring-[#36569C]" onClick={() => onOpen(url)} type="button" aria-label={`View ${label}`}>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={url} alt="" className={`h-full w-full ${label === "Business Logo" ? "object-contain" : "object-cover"}`} />
  </button>;
}

export default function MerchantDocumentsModal({
  open,
  onClose,
  merchant,
  loading = false,
  loadError,
  actionError,
  onRetry,
  canReview = false,
  canApprove = false,
  onApprove,
  onReject,
}: {
  open: boolean;
  onClose: () => void;
  merchant?: Merchant;
  loading?: boolean;
  loadError?: string | null;
  actionError?: string | null;
  onRetry?: () => void;
  canReview?: boolean;
  canApprove?: boolean;
  onApprove: () => void;
  onReject: () => void;
}) {
  const [lightbox, setLightbox] = React.useState<string | null>(null);
  const [reviewed, setReviewed] = React.useState<Record<string, string>>({});
  const [reason, setReason] = React.useState<Record<string, string>>({});
  const [cacRegisteredName, setCacRegisteredName] = React.useState("");
  const [busy, setBusy] = React.useState<string | null>(null);
  const [error, setError] = React.useState("");
  React.useEffect(() => {
    setReviewed({});
    setReason({});
    setError("");
  }, [merchant?.id, open]);
  React.useEffect(() => {
    if (!loading && merchant?.documents) {
      setCacRegisteredName(merchant.documents.find((d) => d.type === "MERCHANT_CAC")?.metadata?.cacRegisteredName || "");
    }
  }, [merchant?.documents, loading]);
  if (!open || !merchant) return null;

  const docs = merchant.documents || [];
  const isVerified = merchant.status === "verified";
  const activePrices = (merchant.prices || []).filter(
    (price) => price.pricePerUnit > 0 && !merchant.disabledServices?.includes(price.serviceType),
  );
  const hasShoes = activePrices.some(
    (price) => price.serviceType === "SHOE_CLEANING" && price.clothType?.displayName === "Shoes",
  );
  const hasClothes = activePrices.some((price) => price.clothType?.displayName !== "Shoes");
  const services = [...new Set(activePrices.map((price) => price.serviceType))]
    .filter((service) => service !== "SHOE_CLEANING" || hasShoes)
    .map((service) => serviceLabels[service] || service.replaceAll("_", " ").toLowerCase());
  const careTier = merchant.category === "PREMIUM" || merchant.category === "EXCLUSIVE"
    ? "Premium"
    : "Basic";
  const exclusive = merchant.isExclusiveCapable || merchant.category === "EXCLUSIVE";
  const primaryDoc = docs.find((d) => d.type === "MERCHANT_CAC");
  const named = imageSlots.some(([type]) =>
    docs.some((doc) => doc.type === type),
  );
  const required = [
    primaryDoc,
    ...imageSlots.map(([type]) => docs.find((doc) => doc.type === type)),
  ];
  const isApproved = (doc: typeof primaryDoc) =>
    !!doc && ["APPROVED", "VERIFIED"].includes(reviewed[doc.id] || doc.status);
  const complete = named
    ? required.every(isApproved)
    : !!primaryDoc &&
      isApproved(primaryDoc) &&
      docs.filter((d) => d.type === "MERCHANT_STORE_IMAGE" && isApproved(d))
        .length >= 4 &&
      docs.some((d) => d.type === "MERCHANT_COVER_IMAGE" && isApproved(d));
  const approvedCount = named
    ? required.filter(isApproved).length
    : Number(isApproved(primaryDoc)) +
      Math.min(4, docs.filter((d) => d.type === "MERCHANT_STORE_IMAGE" && isApproved(d)).length) +
      Number(docs.some((d) => d.type === "MERCHANT_COVER_IMAGE" && isApproved(d)));
  const requiredCount = named ? required.length : 6;
  const rejectedCount = docs.filter((d) => (reviewed[d.id] || d.status) === "REJECTED").length;
  const legacyStores = docs.filter((d) => d.type === "MERCHANT_STORE_IMAGE");
  const reviewCards = [
    { label: "CAC document", doc: primaryDoc },
    ...(named
      ? imageSlots.map(([type, label]) => ({ label, doc: docs.find((d) => d.type === type) }))
      : [
          { label: "Legacy cover photo", doc: docs.find((d) => d.type === "MERCHANT_COVER_IMAGE") },
          ...Array.from({ length: 4 }, (_, index) => ({ label: `Legacy store photo ${index + 1}`, doc: legacyStores[index] })),
        ]),
    ...docs.filter((d) => d.type !== "MERCHANT_CAC" &&
      !imageSlots.some(([type]) => type === d.type) &&
      (named || (d.type !== "MERCHANT_COVER_IMAGE" && d.type !== "MERCHANT_STORE_IMAGE") ||
        (d.type === "MERCHANT_STORE_IMAGE" && legacyStores.indexOf(d) >= 4)))
      .map((doc) => ({ label: `Additional ${doc.type.toLowerCase().replaceAll("_", " ")}`, doc })),
  ];
  const review = async (id: string, status: "APPROVED" | "REJECTED") => {
    if (id === primaryDoc?.id && status === "APPROVED" &&
      (cacRegisteredName.trim().length < 3 || cacRegisteredName.trim().length > 160)) {
      setError("Enter the registered name shown on the CAC document (3–160 characters).");
      return;
    }
    if (status === "REJECTED" && !reason[id]?.trim()) {
      setError("Enter a reason for this image rejection.");
      return;
    }
    setBusy(id);
    setError("");
    try {
      await reviewMerchantDocument(id, status, reason[id], id === primaryDoc?.id && status === "APPROVED" ? cacRegisteredName.trim() : undefined);
      setReviewed((prev) => ({ ...prev, [id]: status }));
    } catch (e: any) {
      setError(toUserError(e, "Could not save review. Please retry."));
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <ModalBase open={open} onClose={onClose} width={1040} z={100} ariaLabel={`Review ${merchant.businessName}`}>
        <div className="flex min-h-0 flex-col overflow-hidden rounded-2xl" style={{ maxHeight: "calc(100dvh - 2rem)" }}>
          <header className="shrink-0 border-b border-slate-200 bg-white px-5 pb-5 pt-6 sm:px-7">
            <div className="pr-10">
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#36569C]">Merchant approval</p>
              <h2 className="mt-1 text-2xl font-semibold tracking-tight text-[#071D59]">Review {merchant.businessName}</h2>
              <p className="mt-1 text-sm text-slate-600">Check each required file before making a decision.</p>
            </div>
            <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-600">
              <span className="inline-flex items-center gap-1.5"><MapPin className="h-4 w-4" aria-hidden="true" />{merchant.city || "Location unavailable"}</span>
              <a className="inline-flex items-center gap-1.5 text-[#071D59] hover:underline" href={`tel:${merchant.phoneNumber}`}><Phone className="h-4 w-4" aria-hidden="true" />{merchant.phoneNumber}</a>
            </div>
          </header>

          <div className="min-h-0 flex-1 overflow-y-auto bg-[#F7F9FC] px-5 py-5 sm:px-7 sm:py-6">
          {loading ? (
            <div role="status" aria-label="Loading merchant documents" className="motion-safe:animate-pulse space-y-5">
              <span className="sr-only">Loading merchant documents…</span>
              <div className="grid gap-3 sm:grid-cols-3">{Array.from({ length: 3 }, (_, i) => <div key={i} className="h-20 rounded-xl bg-slate-200" />)}</div>
              <div className="grid gap-4 md:grid-cols-2">{Array.from({ length: 4 }, (_, i) => <div key={i} className="rounded-2xl border border-slate-200 bg-white p-4"><div className="h-4 w-32 rounded bg-slate-200" /><div className="mt-4 h-36 rounded-xl bg-slate-100" /><div className="mt-4 h-10 rounded-lg bg-slate-100" /></div>)}</div>
            </div>
          ) : loadError ? (
            <div role="alert" className="mx-auto max-w-xl rounded-2xl border border-rose-200 bg-white p-8 text-center shadow-sm">
              <AlertCircle className="mx-auto h-9 w-9 text-rose-600" aria-hidden="true" />
              <h3 className="mt-3 text-lg font-semibold text-slate-900">Documents could not be loaded</h3>
              <p className="mt-2 text-sm text-slate-600">{loadError}</p>
              {onRetry && <button type="button" onClick={onRetry} className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#071D59] px-5 text-sm font-semibold text-white hover:bg-[#102C7A]"><RefreshCw className="h-4 w-4" />Try again</button>}
            </div>
          ) : <div className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs font-medium text-slate-500">Required files approved</p><p className="mt-1 text-2xl font-semibold text-[#071D59]">{approvedCount}<span className="text-base font-normal text-slate-400"> / {requiredCount}</span></p></div>
              <div className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs font-medium text-slate-500">Application</p><p className="mt-2 inline-flex items-center gap-2 text-sm font-semibold text-slate-900">{merchant.onboardingSubmittedAt ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <Clock3 className="h-4 w-4 text-amber-600" />}{merchant.onboardingSubmittedAt ? "Submitted" : "Setup in progress"}</p></div>
              <div className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs font-medium text-slate-500">Needs attention</p><p className="mt-1 text-2xl font-semibold text-slate-900">{rejectedCount}<span className="ml-2 text-sm font-normal text-slate-500">rejected files</span></p></div>
            </div>
            <div className="flex items-start gap-2 rounded-xl border border-[#D8E2F4] bg-[#EDF3FF] px-4 py-3 text-sm text-[#244477]"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /><p>{isVerified ? "This merchant is verified. Approved changes are live; use Profile updates to review later edits." : complete && merchant.onboardingSubmittedAt ? "All required files are approved. This merchant is ready for a final decision." : !merchant.onboardingSubmittedAt ? "The merchant is still completing setup. Approval becomes available after submission and file review." : "Review every required file. Approved files count toward the final merchant decision."}</p></div>
            {merchant.prices && <div className="flex flex-wrap gap-x-6 gap-y-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700"><span><strong className="text-slate-900">Care:</strong> {careTier}{exclusive ? " · Exclusive" : ""}</span><span><strong className="text-slate-900">Items:</strong> {[hasClothes && "Clothes", hasShoes && "Shoes"].filter(Boolean).join(" and ") || "No priced items"}</span><span><strong className="text-slate-900">Services:</strong> {services.join(", ") || "None offered"}</span><span><strong className="text-slate-900">Speed:</strong> {merchant.offersSuperExpress && hasClothes ? "Super Express available" : "Standard and Express"}</span></div>}
            <div><h3 className="text-lg font-semibold text-[#071D59]">Business files</h3><p className="text-sm text-slate-600">Open a file to inspect it, then record its review.</p></div>
            <div className="grid gap-4 md:grid-cols-2">
            {reviewCards.map(({ label, doc }) => (
              <article key={doc?.id || label} className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex items-start justify-between gap-3"><h4 className="font-semibold text-slate-900">{label}</h4>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold capitalize ring-1 ${doc && ["APPROVED", "VERIFIED"].includes(reviewed[doc.id] || doc.status) ? "bg-emerald-50 text-emerald-800 ring-emerald-200" : doc && (reviewed[doc.id] || doc.status) === "REJECTED" ? "bg-rose-50 text-rose-700 ring-rose-200" : "bg-amber-50 text-amber-800 ring-amber-200"}`}>
                    {doc ? isVerified && (reviewed[doc.id] || doc.status) === "APPROVED" ? "Live" : (reviewed[doc.id] || doc.status).toLowerCase() : "Missing"}
                  </span>
                </div>
                {doc ? (
                  <>
                    <div className="mt-3">
                      <DocTile url={doc.url} label={label} onOpen={setLightbox} />
                    </div>
                    {doc.metadata?.reviewReason && (reviewed[doc.id] || doc.status) === "REJECTED" ? (
                      <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-800">
                        Reason: {doc.metadata.reviewReason}
                      </p>
                    ) : null}
                    {doc.type === "MERCHANT_CAC" ? (
                      <label className="mt-4 block text-xs font-semibold text-slate-700">
                        Registered name on CAC
                        <input
                          aria-label="Registered name on CAC"
                          disabled={!canReview || !!busy}
                          className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm font-normal text-slate-900 focus:border-[#36569C] focus:outline-none disabled:bg-slate-50"
                          value={cacRegisteredName}
                          onChange={(e) => setCacRegisteredName(e.target.value)}
                          placeholder="Enter the legal name on the certificate"
                        />
                      </label>
                    ) : null}
                    {canReview && <label className="mt-3 block text-xs font-semibold text-slate-700">
                      Reason for rejection
                      <input
                        aria-label={`${label} rejection reason`}
                        disabled={!!busy}
                        placeholder="What should the merchant replace or correct?"
                        className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm font-normal text-slate-900 focus:border-[#36569C] focus:outline-none disabled:bg-slate-50"
                        value={reason[doc.id] || ""}
                        onChange={(e) =>
                          setReason((prev) => ({
                            ...prev,
                            [doc.id]: e.target.value,
                          }))
                        }
                      />
                    </label>}
                    {canReview && <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        disabled={!!busy || isApproved(doc)}
                        onClick={() => review(doc.id, "APPROVED")}
                        className="min-h-10 rounded-lg bg-[#071D59] px-4 text-xs font-semibold text-white hover:bg-[#102C7A] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {busy === doc.id ? "Saving…" : "Approve file"}
                      </button>
                      <button
                        disabled={!!busy || (reviewed[doc.id] || doc.status) === "REJECTED"}
                        onClick={() => review(doc.id, "REJECTED")}
                        className="min-h-10 rounded-lg border border-rose-200 px-4 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        Reject file
                      </button>
                    </div>}
                  </>
                ) : (
                  <div className="mt-3"><DocTile label={label} onOpen={setLightbox} /><p className="mt-3 text-xs text-slate-500">Waiting for the merchant to submit this file.</p></div>
                )}
              </article>
            ))}
            </div>
          </div>}
          </div>
          <footer className="sticky bottom-0 z-10 shrink-0 border-t border-slate-200 bg-white px-5 py-4 sm:px-7">
            {(error || actionError) && <p role="alert" className="mb-3 text-sm text-rose-700">{error || actionError}</p>}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="max-w-xl text-xs text-slate-600">
                {loading ? "Loading review details…" : loadError ? "Reload the documents to continue." : !merchant.onboardingSubmittedAt ? "Waiting for the merchant to submit onboarding." : !complete ? "Approve all required files before approving this merchant." : "Required files are approved."}
              </p>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={onClose} className="min-h-11 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50">Close</button>
                {canApprove && <>
                  <button type="button" disabled={!merchant.onboardingSubmittedAt || loading || !!loadError || !!busy} onClick={onReject} className="min-h-11 rounded-xl border border-rose-200 px-4 text-sm font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-40">Reject merchant</button>
                  <button type="button" disabled={!merchant.onboardingSubmittedAt || !complete || loading || !!loadError || !!busy} onClick={onApprove} className="min-h-11 rounded-xl bg-[#071D59] px-5 text-sm font-semibold text-white hover:bg-[#102C7A] disabled:cursor-not-allowed disabled:opacity-40">Approve merchant</button>
                </>}
              </div>
            </div>
          </footer>
        </div>
      </ModalBase>

      <Lightbox
        open={!!lightbox}
        src={lightbox || ""}
        onClose={() => setLightbox(null)}
      />
    </>
  );
}
