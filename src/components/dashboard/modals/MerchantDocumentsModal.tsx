"use client";
import * as React from "react";
import { toUserError } from "@/lib/api";
import { MapPin, Phone } from "lucide-react";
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

export default function MerchantDocumentsModal({
  open,
  onClose,
  merchant,
  loading = false,
  loadError,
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
    setCacRegisteredName(merchant?.documents?.find((d) => d.type === "MERCHANT_CAC")?.metadata?.cacRegisteredName || "");
    setError("");
  }, [merchant?.id, open]);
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

  const DocTile = ({
    url,
    label,
    small = false,
  }: {
    url?: string;
    label: string;
    small?: boolean;
  }) =>
    url && /\.pdf(?:[?#]|$)/i.test(url) ? (
      <a
        href={url}
        target="_blank"
        rel="noreferrer"
        className="inline-flex min-h-11 items-center rounded border px-4 text-blue-900"
      >
        Open {label} PDF
      </a>
    ) : (
      <button
        className={`relative rounded-lg bg-gray-200 overflow-hidden ${small ? "h-[76px]" : "h-[140px] w-[220px]"}`}
        onClick={() => url && setLightbox(url)}
        type="button"
      >
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={url}
            alt={label}
            className={`h-full w-full ${label === "Business Logo" ? "object-contain" : "object-cover"}`}
          />
        ) : (
          <span className="absolute inset-0 grid place-items-center text-gray-600 text-sm">
            No file
          </span>
        )}
      </button>
    );

  return (
    <>
      <ModalBase open={open} onClose={onClose} width={540} z={100}>
        <div className="px-6 pt-6 pb-5">
          <h3 className="text-[24px] font-semibold text-gray-900 text-center">
            Business images and documents
          </h3>
          {isVerified && <p className="mt-2 text-center text-sm text-gray-600">Merchant edits are live immediately. Use Profile updates to reject a change.</p>}

          <div className="mt-4 flex items-center justify-center gap-8 text-[14px]">
            <div className="flex items-center gap-2 text-blue-900">
              <MapPin className="h-4 w-4" />
              <span className="font-medium">
                {merchant.businessName}, {merchant.city ?? "-"}
              </span>
            </div>
            <a
              className="flex items-center gap-2 text-blue-700 hover:underline"
              href={`tel:${merchant.phoneNumber}`}
            >
              <Phone className="h-4 w-4" />
              {merchant.phoneNumber}
            </a>
          </div>

          {!loading && merchant.prices && (
            <dl className="mt-5 space-y-2 border-y border-gray-200 py-3 text-sm">
              <div className="grid grid-cols-[90px_1fr] gap-3">
                <dt className="text-gray-500">Care</dt>
                <dd className="font-medium text-[#0B1E5B]">{careTier}{exclusive ? " · Exclusive" : ""}</dd>
              </div>
              <div className="grid grid-cols-[90px_1fr] gap-3">
                <dt className="text-gray-500">Items</dt>
                <dd>{[hasClothes && "Clothes", hasShoes && "Shoes"].filter(Boolean).join(" and ") || "No priced items"}</dd>
              </div>
              <div className="grid grid-cols-[90px_1fr] gap-3">
                <dt className="text-gray-500">Services</dt>
                <dd>{services.join(", ") || "None offered"}</dd>
              </div>
              <div className="grid grid-cols-[90px_1fr] gap-3">
                <dt className="text-gray-500">Speed</dt>
                <dd>{merchant.offersSuperExpress && hasClothes ? "Super Express available" : "Standard and Express"}</dd>
              </div>
            </dl>
          )}

          {loading ? <p className="mt-5 text-sm text-gray-600">Loading documents…</p> : null}
          {loadError ? <p role="alert" className="mt-5 text-sm text-red-700">{loadError}</p> : null}
          {!loading && !loadError && <div className="mt-5 max-h-[55vh] overflow-y-auto space-y-4">
            {[
              ...(named ? imageSlots : []).map(([type, label]) => ({
                label,
                doc: docs.find((d) => d.type === type),
              })),
              { label: "CAC document", doc: primaryDoc },
              ...docs
                .filter(
                  (d) =>
                    !imageSlots.some(([type]) => type === d.type) &&
                    d.type !== "MERCHANT_CAC",
                )
                .map((doc) => ({ label: doc.type === "MERCHANT_COVER_IMAGE" ? "Legacy cover photo" : doc.type === "MERCHANT_STORE_IMAGE" ? "Legacy store photo" : `Legacy: ${doc.type}`, doc })),
            ].map(({ label, doc }) => (
              <div key={doc?.id || label} className="border-b pb-4">
                <div className="font-semibold text-gray-900">{label}</div>
                <div className="mt-2 text-sm text-gray-600">
                  {doc ? isVerified && doc.status === "APPROVED" ? "Live" : reviewed[doc.id] || doc.status : "Missing"}
                </div>
                {doc ? (
                  <>
                    <div className="mt-3">
                      <DocTile url={doc.url} label={label} />
                    </div>
                    {doc.metadata?.reviewReason ? (
                      <p className="text-sm text-red-700 mt-2">
                        {doc.metadata.reviewReason}
                      </p>
                    ) : null}
                    {doc.type === "MERCHANT_CAC" ? (
                      <label className="block text-sm mt-3 text-gray-700">
                        Registered name on CAC
                        <input
                          aria-label="Registered name on CAC"
                          className="mt-1 w-full rounded border border-gray-300 px-3 py-2 text-gray-900"
                          value={cacRegisteredName}
                          onChange={(e) => setCacRegisteredName(e.target.value)}
                          placeholder="Enter the legal name on the certificate"
                        />
                      </label>
                    ) : null}
                    <label className="block text-sm mt-3">
                      Replacement reason
                      <input
                        aria-label={`${label} rejection reason`}
                        className="mt-1 w-full rounded border p-2"
                        value={reason[doc.id] || ""}
                        onChange={(e) =>
                          setReason((prev) => ({
                            ...prev,
                            [doc.id]: e.target.value,
                          }))
                        }
                      />
                    </label>
                    {canReview && <div className="flex gap-3 mt-3">
                      <button
                        disabled={!!busy}
                        onClick={() => review(doc.id, "APPROVED")}
                        className="rounded bg-[#233A78] text-white px-3 py-2"
                      >
                        Approve file
                      </button>
                      <button
                        disabled={!!busy}
                        onClick={() => review(doc.id, "REJECTED")}
                        className="rounded border px-3 py-2"
                      >
                        Reject file
                      </button>
                    </div>}
                  </>
                ) : (
                  <p className="text-sm text-gray-500 mt-2">
                    Merchant must submit this category.
                  </p>
                )}
              </div>
            ))}
          </div>}
          {error ? (
            <p role="alert" className="mt-3 text-sm text-red-700">
              {error}
            </p>
          ) : null}
          {!merchant.onboardingSubmittedAt ? (
            <p className="mt-3 text-sm text-gray-600">The merchant has not submitted onboarding yet.</p>
          ) : !complete ? (
            <p className="mt-3 text-sm text-gray-600">
              Review and approve all required documents before approving this
              merchant. Legacy files retain their original labels.
            </p>
          ) : null}

          {canApprove && <div className="mt-6 flex flex-col gap-3">
            <button
              disabled={!canApprove || !merchant.onboardingSubmittedAt || !complete || !!busy || loading || !!loadError}
              onClick={() => {
                onApprove();
                onClose();
              }}
              className="h-11 rounded-xl bg-[#233A78] text-white font-semibold disabled:opacity-40"
            >
              Approve
            </button>
            <button
              disabled={!merchant.onboardingSubmittedAt || loading || !!loadError || !!busy}
              onClick={() => {
                onReject();
                onClose();
              }}
              className="h-11 rounded-xl bg-white text-gray-700 border"
            >
              Reject
            </button>
          </div>}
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
