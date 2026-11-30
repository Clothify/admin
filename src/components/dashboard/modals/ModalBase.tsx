"use client";
import * as React from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

export default function ModalBase({
  open,
  onClose,
  width = 600,
  z = 100, // Stack level (confirm will pass a higher one)
  children,
  hideClose = false,
  ariaLabel = "Dialog",
}: {
  open: boolean;
  onClose: () => void;
  width?: number;
  z?: number;
  children: React.ReactNode;
  hideClose?: boolean;
  ariaLabel?: string;
}) {
  const [el, setEl] = React.useState<HTMLDivElement | null>(null);
  const panelRef = React.useRef<HTMLDivElement | null>(null);
  const closeRef = React.useRef(onClose);
  React.useEffect(() => { closeRef.current = onClose; }, [onClose]);

  React.useEffect(() => {
    const portal = document.createElement("div");
    portal.setAttribute("data-portal", "modal");
    document.body.appendChild(portal);
    setEl(portal);
    return () => {
      document.body.removeChild(portal);
    };
  }, []);

  React.useEffect(() => {
    if (!open || !el) return;
    const previous = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    const focusable = () => Array.from(panel?.querySelectorAll<HTMLElement>(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ) || []);
    (focusable()[0] || panel)?.focus();

    const onKey = (event: KeyboardEvent) => {
      // A confirmation dialog can open above this one. Only the dialog with
      // keyboard focus should handle Escape and Tab.
      if (!panel?.contains(document.activeElement)) return;
      if (event.key === "Escape") {
        event.preventDefault();
        closeRef.current();
        return;
      }
      if (event.key !== "Tab") return;
      const items = focusable();
      if (!items.length) {
        event.preventDefault();
        panel?.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      previous?.focus();
    };
  }, [open, el]);

  if (!open || !el) return null;

  const backdrop = (
    <div
      className={`fixed inset-0 bg-black/50 transition-opacity`}
      style={{ zIndex: z }}
      onClick={onClose}
    />
  );

  const panel = (
    <div
      className="fixed inset-0 flex items-center justify-center p-4"
      style={{ zIndex: z + 1 }}
      aria-modal="true"
      role="dialog"
      aria-label={ariaLabel}
      ref={panelRef}
      tabIndex={-1}
    >
      <div
        className="relative w-full bg-white rounded-2xl shadow-2xl"
        style={{ maxWidth: width }}
        onClick={(e) => e.stopPropagation()}
      >
        {!hideClose && (
          <button
            className="absolute right-4 top-4 rounded p-1 hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#071D59]"
            onClick={onClose}
            aria-label="Close"
          >
            <X className="h-5 w-5 text-gray-500" />
          </button>
        )}
        {children}
      </div>
    </div>
  );

  return createPortal(
    <>
      {backdrop}
      {panel}
    </>,
    el
  );
}
