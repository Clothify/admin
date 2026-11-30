"use client";
import * as React from "react";
import ModalBase from "./ModalBase";

const COPY: Record<"suspend"|"activate"|"approve"|"reject", {title:string; body:string; ctaTone:"red"|"blue"}> = {
  suspend: { title: "Are you sure you want to suspend this user ?", body: "Suspending this user means they will not be able to make any wash order", ctaTone:"red" },
  activate:{ title: "Are you sure you want to activate this user ?", body: "Activating this user means they will be able to make wash order", ctaTone:"blue" },
  approve: { title: "Approve this merchant?", body: "The merchant will be able to go online and receive wash orders.", ctaTone:"blue" },
  reject:  { title: "Reject this merchant?", body: "The merchant will not be able to receive wash orders.", ctaTone:"red" },
};

export default function ConfirmMerchantActionModal({
  open, kind, count = 1, requireRejectReason = false, busy = false, onCancel, onConfirm,
}: {
  open: boolean;
  kind: "suspend" | "activate" | "approve" | "reject";
  count?: number;                // supports bulk too
  requireRejectReason?: boolean;
  busy?: boolean;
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
    <ModalBase open={open} onClose={() => { if (!busy) onCancel(); }} width={600} z={160} ariaLabel={c.title}>
      <div className="px-6 pb-5 pt-6 sm:px-8">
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
              required
              disabled={busy}
              className="mt-2 w-full rounded border border-slate-300 px-3 py-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#071D59] disabled:bg-slate-50"
              placeholder="Explain what the merchant needs to correct"
            />
          </label>
        )}

        <div className="mt-6 flex items-center justify-end gap-3">
          <button onClick={onCancel} disabled={busy} className="h-11 rounded border border-slate-300 px-5 text-slate-800 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#071D59] disabled:opacity-40">
            Cancel
          </button>
          <button
            onClick={() => onConfirm(needsReason ? reason.trim() : undefined)}
            disabled={busy || (needsReason && !reason.trim())}
            aria-busy={busy}
            className={`h-11 rounded px-6 font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#071D59] disabled:opacity-40 ${
              c.ctaTone === "red" ? "bg-rose-500 hover:bg-rose-600" : "bg-[#233A78] hover:bg-[#1c2f5d]"
            }`}
          >
            {busy ? "Saving…" : kind === "approve" ? "Approve merchant" : kind === "reject" ? "Reject merchant" : "Confirm"}
          </button>
        </div>
      </div>
    </ModalBase>
  );
}
