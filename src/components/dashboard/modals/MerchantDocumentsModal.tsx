"use client";

import * as React from "react";
import { toUserError } from "@/lib/api";
import type { Merchant, MerchantDocument } from "@/lib/merchants";
import { reviewMerchantDocument } from "@/lib/merchants";
import ModalBase from "./ModalBase";
import Lightbox from "./PhotoLightbox";

const imageSlots = [
  ["MERCHANT_BUSINESS_LOGO", "Business logo"],
  ["MERCHANT_STOREFRONT", "Storefront"],
  ["MERCHANT_INTERIOR", "Interior"],
  ["MERCHANT_EQUIPMENT", "Equipment"],
  ["MERCHANT_FINISHED_LAUNDRY", "Finished laundry"],
] as const;

const serviceLabels: Record<string, string> = {
  WASH: "Wash",
  IRON: "Iron",
  WASH_AND_IRON: "Wash and iron",
  STEAM_WASH: "Steam wash",
  STARCH: "Starch",
  SHOE_CLEANING: "Shoe cleaning",
};

type ReviewFile = { label: string; doc?: MerchantDocument };

function fileStatus(doc: MerchantDocument | undefined, reviewed: Record<string, string>, verified: boolean) {
  if (!doc) return "Missing";
  const status = reviewed[doc.id] || doc.status;
  if (verified && status === "APPROVED") return "Live";
  if (status === "APPROVED" || status === "VERIFIED") return "Approved";
  if (status === "REJECTED") return "Rejected";
  return "Pending review";
}

function FilePreview({ file, onOpen }: { file: ReviewFile; onOpen: (url: string) => void }) {
  const url = file.doc?.url;
  if (!url) {
    return <div className="flex h-64 items-center justify-center border border-slate-200 bg-slate-50 text-sm text-slate-600">No file submitted</div>;
  }
  if (/\.pdf(?:[?#]|$)/i.test(url)) {
    return <div className="flex h-64 items-center justify-center border border-slate-200 bg-slate-50">
      <a href={url} target="_blank" rel="noreferrer" className="rounded border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-[#071D59] underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#071D59]">Open {file.label} PDF in a new tab</a>
    </div>;
  }
  return <button type="button" onClick={() => onOpen(url)} aria-label={`Enlarge ${file.label}`} className="flex h-64 w-full items-center justify-center overflow-hidden border border-slate-200 bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#071D59]">
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={url} alt="" className="max-h-full max-w-full object-contain" />
  </button>;
}

export default function MerchantDocumentsModal({
  open, onClose, merchant, loading = false, loadError, actionError, onRetry,
  canReview = false, canApprove = false, onApprove, onReject,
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
  const [selectedIndex, setSelectedIndex] = React.useState(0);
  const [reviewed, setReviewed] = React.useState<Record<string, string>>({});
  const [reason, setReason] = React.useState<Record<string, string>>({});
  const [cacRegisteredName, setCacRegisteredName] = React.useState("");
  const [busy, setBusy] = React.useState<string | null>(null);
  const [error, setError] = React.useState("");
  const cacNameRef = React.useRef<HTMLInputElement>(null);
  const reasonRef = React.useRef<HTMLTextAreaElement>(null);

  React.useEffect(() => {
    setSelectedIndex(0);
    setReviewed({});
    setReason({});
    setError("");
    setLightbox(null);
  }, [merchant?.id, open]);
  React.useEffect(() => {
    if (!loading && merchant?.documents) {
      setCacRegisteredName(merchant.documents.find((d) => d.type === "MERCHANT_CAC")?.metadata?.cacRegisteredName || "");
    }
  }, [merchant?.documents, loading]);
  if (!open || !merchant) return null;

  const docs = merchant.documents || [];
  const isVerified = merchant.status === "verified";
  const primaryDoc = docs.find((doc) => doc.type === "MERCHANT_CAC");
  const named = imageSlots.some(([type]) => docs.some((doc) => doc.type === type));
  const isApproved = (doc?: MerchantDocument) => !!doc && ["APPROVED", "VERIFIED"].includes(reviewed[doc.id] || doc.status);
  const required = [primaryDoc, ...imageSlots.map(([type]) => docs.find((doc) => doc.type === type))];
  const legacyStores = docs.filter((doc) => doc.type === "MERCHANT_STORE_IMAGE");
  const legacyCover = docs.find((doc) => doc.type === "MERCHANT_COVER_IMAGE");
  const complete = named
    ? required.every(isApproved)
    : isApproved(primaryDoc) && isApproved(legacyCover) && legacyStores.filter(isApproved).length >= 4;
  const approvedCount = named
    ? required.filter(isApproved).length
    : Number(isApproved(primaryDoc)) + Number(isApproved(legacyCover)) + Math.min(4, legacyStores.filter(isApproved).length);
  const requiredCount = 6;
  const files: ReviewFile[] = [
    { label: "CAC document", doc: primaryDoc },
    ...(named
      ? imageSlots.map(([type, label]) => ({ label, doc: docs.find((doc) => doc.type === type) }))
      : [
          { label: "Cover photo", doc: legacyCover },
          ...Array.from({ length: 4 }, (_, index) => ({ label: `Store photo ${index + 1}`, doc: legacyStores[index] })),
        ]),
    ...docs.filter((doc) => doc.type !== "MERCHANT_CAC" &&
      !imageSlots.some(([type]) => type === doc.type) &&
      (named || (doc.type !== "MERCHANT_COVER_IMAGE" && doc.type !== "MERCHANT_STORE_IMAGE") ||
        (doc.type === "MERCHANT_STORE_IMAGE" && legacyStores.indexOf(doc) >= 4)))
      .map((doc) => ({ label: `Other: ${doc.type.toLowerCase().replaceAll("_", " ")}`, doc })),
  ];
  const selected = files[Math.min(selectedIndex, files.length - 1)];
  const selectedDoc = selected.doc;
  const selectedStatus = fileStatus(selectedDoc, reviewed, isVerified);

  const activePrices = (merchant.prices || []).filter((price) => price.pricePerUnit > 0 && !merchant.disabledServices?.includes(price.serviceType));
  const hasShoes = activePrices.some((price) => price.serviceType === "SHOE_CLEANING" && price.clothType?.displayName === "Shoes");
  const hasClothes = activePrices.some((price) => price.clothType?.displayName !== "Shoes");
  const services = [...new Set(activePrices.map((price) => price.serviceType))]
    .filter((service) => service !== "SHOE_CLEANING" || hasShoes)
    .map((service) => serviceLabels[service] || service.replaceAll("_", " ").toLowerCase());
  const careTier = merchant.category === "PREMIUM" || merchant.category === "EXCLUSIVE" ? "Premium" : "Basic";
  const exclusive = merchant.isExclusiveCapable || merchant.category === "EXCLUSIVE";

  const review = async (id: string, status: "APPROVED" | "REJECTED") => {
    if (id === primaryDoc?.id && status === "APPROVED" &&
      (cacRegisteredName.trim().length < 3 || cacRegisteredName.trim().length > 160)) {
      setError("Enter the registered name shown on the CAC document (3–160 characters).");
      cacNameRef.current?.focus();
      return;
    }
    if (status === "REJECTED" && !reason[id]?.trim()) {
      setError("Enter a reason before rejecting this file.");
      reasonRef.current?.focus();
      return;
    }
    setBusy(id);
    setError("");
    try {
      await reviewMerchantDocument(id, status, reason[id], id === primaryDoc?.id && status === "APPROVED" ? cacRegisteredName.trim() : undefined);
      setReviewed((current) => ({ ...current, [id]: status }));
    } catch (caught) {
      setError(toUserError(caught, "Could not save the file review. Try again."));
    } finally {
      setBusy(null);
    }
  };

  const decisionDisabled = !merchant.onboardingSubmittedAt || loading || !!loadError || !!busy;

  return <>
    <ModalBase open={open} onClose={onClose} width={1080} z={100} ariaLabel={`Review ${merchant.businessName}`}>
      <div className="flex min-h-0 flex-col overflow-hidden rounded-lg bg-white" style={{ maxHeight: "calc(100dvh - 2rem)" }}>
        <header className="shrink-0 border-b border-slate-200 px-6 py-5 pr-14">
          <h2 className="text-xl font-semibold text-slate-950">Review merchant</h2>
          <p className="mt-1 text-sm text-slate-700">{merchant.businessName} · {merchant.city || "Location unavailable"} · <a href={`tel:${merchant.phoneNumber}`} className="text-[#071D59] underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#071D59]">{merchant.phoneNumber}</a></p>
          {!loading && !loadError && <p aria-live="polite" className="mt-2 text-sm text-slate-700">{approvedCount} of {requiredCount} required files approved · {merchant.onboardingSubmittedAt ? "Application submitted" : "Setup in progress"}</p>}
        </header>

        {loading ? <div role="status" className="min-h-80 flex-1 px-6 py-8 text-sm text-slate-700">Loading merchant documents…</div> : loadError ? (
          <div role="alert" className="min-h-80 flex-1 px-6 py-8">
            <h3 className="font-semibold text-slate-950">Could not load merchant documents</h3>
            <p className="mt-2 text-sm text-slate-700">{loadError}</p>
            {onRetry && <button type="button" onClick={onRetry} className="mt-4 rounded border border-slate-300 px-4 py-2.5 text-sm font-medium text-[#071D59] hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#071D59]">Try again</button>}
          </div>
        ) : <div className="min-h-0 flex-1 overflow-y-auto lg:grid lg:grid-cols-[270px_minmax(0,1fr)]">
          <nav aria-label="Business files" className="border-b border-slate-200 px-4 py-5 lg:border-b-0 lg:border-r">
            <h3 className="px-2 text-sm font-semibold text-slate-950">Business files</h3>
            <ol className="mt-3 space-y-1">
              {files.map((file, index) => <li key={file.doc?.id || file.label}>
                <button type="button" aria-current={index === selectedIndex ? "true" : undefined} aria-controls="merchant-file-detail" onClick={() => { setSelectedIndex(index); setError(""); }} className={`flex w-full items-start justify-between gap-3 rounded px-2.5 py-2.5 text-left text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#071D59] ${index === selectedIndex ? "bg-slate-100 font-semibold text-slate-950" : "text-slate-800 hover:bg-slate-50"}`}>
                  <span>{file.label}</span><span className="shrink-0 text-xs font-normal text-slate-600">{fileStatus(file.doc, reviewed, isVerified)}</span>
                </button>
              </li>)}
            </ol>
          </nav>

          <section id="merchant-file-detail" aria-labelledby="selected-file-title" className="min-w-0 px-6 py-5 lg:px-8">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 id="selected-file-title" aria-live="polite" className="text-lg font-semibold text-slate-950">{selected.label}</h3>
              <span className="text-sm font-medium text-slate-700">{selectedStatus}</span>
            </div>
            {selectedDoc?.url && !/\.pdf(?:[?#]|$)/i.test(selectedDoc.url) && <p className="mt-1 text-sm text-slate-600">Select the image to enlarge it.</p>}
            <div className="mt-4 max-w-3xl"><FilePreview file={selected} onOpen={setLightbox} /></div>
            {selectedDoc?.metadata?.reviewReason && selectedStatus === "Rejected" && <p className="mt-3 max-w-3xl border-l-2 border-rose-500 pl-3 text-sm text-slate-800">Previous reason: {selectedDoc.metadata.reviewReason}</p>}
            {!selectedDoc && <p className="mt-4 text-sm text-slate-700">The merchant has not submitted this file.</p>}

            {selectedDoc && <div className="mt-6 max-w-3xl border-t border-slate-200 pt-5">
              <h4 className="text-sm font-semibold text-slate-950">File review</h4>
              {selectedDoc.type === "MERCHANT_CAC" && <label className="mt-4 block text-sm font-medium text-slate-800">Registered name on CAC
                <input ref={cacNameRef} value={cacRegisteredName} onChange={(event) => setCacRegisteredName(event.target.value)} disabled={!canReview || !!busy} aria-invalid={error.startsWith("Enter the registered name") || undefined} className="mt-1.5 block w-full rounded border border-slate-300 px-3 py-2.5 text-sm text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#071D59] disabled:bg-slate-50" placeholder="Name shown on the certificate" />
              </label>}
              {canReview && <>
                <label className="mt-4 block text-sm font-medium text-slate-800">Reason for rejection
                  <textarea ref={reasonRef} rows={3} value={reason[selectedDoc.id] || ""} onChange={(event) => setReason((current) => ({ ...current, [selectedDoc.id]: event.target.value }))} disabled={!!busy} aria-invalid={error.startsWith("Enter a reason") || undefined} aria-describedby="rejection-help" className="mt-1.5 block w-full rounded border border-slate-300 px-3 py-2.5 text-sm text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#071D59] disabled:bg-slate-50" />
                </label>
                <p id="rejection-help" className="mt-1 text-xs text-slate-600">Required when rejecting a file.</p>
                {error && <p role="alert" className="mt-3 text-sm text-rose-700">{error}</p>}
                <div className="mt-4 flex flex-wrap gap-3">
                  <button type="button" disabled={!!busy || isApproved(selectedDoc)} onClick={() => void review(selectedDoc.id, "APPROVED")} className="min-h-10 rounded bg-[#071D59] px-4 py-2 text-sm font-medium text-white hover:bg-[#102C7A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#071D59] disabled:cursor-not-allowed disabled:opacity-50">{busy === selectedDoc.id ? "Saving…" : "Approve file"}</button>
                  <button type="button" disabled={!!busy || selectedStatus === "Rejected"} onClick={() => void review(selectedDoc.id, "REJECTED")} className="min-h-10 rounded border border-slate-300 px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#071D59] disabled:cursor-not-allowed disabled:opacity-50">Reject file</button>
                </div>
              </>}
            </div>}
            {merchant.prices && <div className="mt-8 max-w-3xl border-t border-slate-200 pt-5 text-sm text-slate-700">
              <h4 className="font-semibold text-slate-950">Store services</h4>
              <p className="mt-2">{careTier}{exclusive ? " and exclusive" : ""} care · {[hasClothes && "Clothes", hasShoes && "Shoes"].filter(Boolean).join(" and ") || "No priced items"} · {services.join(", ") || "No services priced"}</p>
            </div>}
          </section>
        </div>}

        <footer className="shrink-0 border-t border-slate-200 bg-white px-6 py-4">
          {actionError && <p role="alert" className="mb-3 text-sm text-rose-700">{actionError}</p>}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-slate-700">{loading ? "Loading review details…" : loadError ? "Reload the documents to continue." : !merchant.onboardingSubmittedAt ? "Waiting for the merchant to submit setup." : !complete ? "Approve all required files before approving this merchant." : "All required files are approved."}</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={onClose} className="min-h-10 rounded border border-slate-300 px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#071D59]">Close</button>
              {canApprove && <>
                <button type="button" disabled={decisionDisabled} onClick={onReject} className="min-h-10 rounded border border-slate-300 px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#071D59] disabled:opacity-50">Reject merchant</button>
                <button type="button" disabled={decisionDisabled || !complete} onClick={onApprove} className="min-h-10 rounded bg-[#071D59] px-4 py-2 text-sm font-medium text-white hover:bg-[#102C7A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#071D59] disabled:opacity-50">Approve merchant</button>
              </>}
            </div>
          </div>
        </footer>
      </div>
    </ModalBase>
    <Lightbox open={!!lightbox} src={lightbox || ""} onClose={() => setLightbox(null)} />
  </>;
}
