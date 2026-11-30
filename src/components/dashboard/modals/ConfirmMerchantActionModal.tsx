"use client";
import * as React from "react";
import ModalBase from "./ModalBase";

const COPY: Record<"suspend"|"activate"|"approve"|"reject", {title:string; body:string; ctaTone:"red"|"blue"}> = {
  suspend: { title: "Are you sure you want to suspend this user ?", body: "Suspending this user means they will not be able to make any wash order", ctaTone:"red" },
  activate:{ title: "Are you sure you want to activate this user ?", body: "Activating this user means they will be able to make wash order", ctaTone:"blue" },
  approve: { title: "Are you sure you want to approve this merchant  ?", body: "Approving this merchant means they will be able to get wash order", ctaTone:"blue" },
  reject:  { title: "Are you sure you want to reject this merchant ?", body: "Rejecting this merchant means they will not be able to get any wash order", ctaTone:"red" },
};

export default function ConfirmMerchantActionModal({
  open, kind, count = 1, requireRejectReason = false, onCancel, onConfirm,
}: {
  open: boolean;
  kind: "suspend" | "activate" | "approve" | "reject";
  count?: number;                // supports bulk too
  requireRejectReason?: boolean;
  onCancel: () => void;
  onConfirm: (reason?: string) => void;
}) {
  const c = COPY[kind];
  const [reason, setReason] = React.useState("");
  React.useEffect(() => {
    if (open) setReason("");
  }, [open, kind]);
  const needsReason = kind === "reject" && requireRejectReason;
  return (
    <ModalBase open={open} onClose={onCancel} width={600} z={160}>
      <div className="px-8 pt-6 pb-5">
        <h3 className="text-[20px] font-semibold text-gray-900">{c.title}</h3>
        {count > 1 && (
          <p className="mt-1 text-sm text-gray-500">
            This will apply to <span className="font-medium text-gray-900">{count}</span> selected merchants.
          </p>
        )}
        <p className="mt-4 text-gray-600 leading-7">{c.body}</p>

        {needsReason && (
          <label className="mt-4 block text-sm text-gray-700">
            Reason sent to the merchant
            <textarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              rows={3}
              className="mt-2 w-full rounded-md border border-gray-300 px-3 py-2"
              placeholder="Explain what the merchant needs to correct"
            />
          </label>
        )}

        <div className="mt-6 flex items-center justify-end gap-3">
          <button onClick={onCancel} className="h-11 px-5 rounded-xl border text-gray-700">
            Cancel
          </button>
          <button
            onClick={() => onConfirm(needsReason ? reason.trim() : undefined)}
            disabled={needsReason && !reason.trim()}
            className={`h-11 px-6 rounded-xl font-semibold text-white disabled:opacity-40 ${
              c.ctaTone === "red" ? "bg-rose-500 hover:bg-rose-600" : "bg-[#233A78] hover:bg-[#1c2f5d]"
            }`}
          >
            Confirm
          </button>
        </div>
      </div>
    </ModalBase>
  );
}
