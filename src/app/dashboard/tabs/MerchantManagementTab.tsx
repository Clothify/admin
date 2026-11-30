// app/(dashboard)/merchant/MerchantManagementTab.tsx
"use client";

import * as React from "react";
import { toUserError } from "@/lib/api";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Filter,
  MoreHorizontal,
  Search as SearchIcon,
  ShieldCheck,
} from "lucide-react";

import Pagination from "@/components/dashboard/tables/Pagination";
import CopyableCell from "@/components/dashboard/tables/CopyableCell";
import UserFilterPopover from "@/components/dashboard/filters/UserFilterPopover";

import MerchantBulkActions from "@/components/dashboard/toolbar/MerchantBulkActions";
import MerchantRowMenu from "@/components/dashboard/menus/MerchantRowMenu";
import AccountProfileLink from "../AccountProfileLink";
import { useDirectoryState, useRememberDirectoryScroll, useRestoreDirectoryScroll } from "../DashboardState";
import MerchantProfileUpdatesPanel from "@/components/dashboard/MerchantProfileUpdatesPanel";
import MerchantDocumentsModal from "@/components/dashboard/modals/MerchantDocumentsModal";
import ConfirmMerchantActionModal from "@/components/dashboard/modals/ConfirmMerchantActionModal";
import { TableLoadingState } from "@/components/dashboard/ui/LoadingState";
import { formatNigerianPhone } from "@/lib/api";
import BankReviewsTab from "./BankReviewsTab";

import {
  fetchMerchants,
  countMerchants,
  setMerchantStatus,
  fetchMerchantDetail,
  Merchant,
  MerchantStatus,
} from "@/lib/merchants";

/* ----------------------------- Local UI: Tabs ----------------------------- */
const Tabs = ({
  active,
  onChange,
  counts,
}: {
  active: MerchantStatus;
  onChange: (t: MerchantStatus) => void;
  counts: Record<MerchantStatus, number>;
}) => {
  const Tab = ({ k, label }: { k: MerchantStatus; label: string }) => {
    const is = active === k;
    return (
      <button
        type="button"
        onClick={() => onChange(k)}
        role="tab"
        aria-selected={is}
        className={`relative px-2 pb-2 text-sm ${
          is ? "text-[#0B1E5B] font-medium" : "text-gray-500"
        }`}
      >
        {label}{" "}
        <span className={`${is ? "text-[#0B1E5B]" : "text-gray-400"}`}>
          ({counts[k] ?? 0})
        </span>
        {is && (
          <span className="absolute left-0 right-0 -bottom-[1px] mx-auto h-[2px] w-[92px] bg-[#0B1E5B] rounded-full" />
        )}
      </button>
    );
  };

  return (
    <div className="flex items-center gap-6 overflow-x-auto pb-1" role="tablist" aria-label="Merchant status">
      <Tab k="verified" label="Verified" />
      <Tab k="pending" label="Pending" />
      <Tab k="rejected" label="Rejected" />
      <Tab k="suspended" label="Suspended" />
    </div>
  );
};

/* ------------------------------- Main Screen ------------------------------ */
export default function MerchantManagementTab({ permissions = [], initialView }: { permissions?: string[]; initialView?: "bank-reviews" }) {
  const searchParams = useSearchParams();
  const bankReviewsOpen = initialView === "bank-reviews" || searchParams.get("view") === "bank-reviews";

  return <div className="space-y-5">
    <nav className="flex gap-1 border-b border-slate-200" aria-label="Merchant views">
      <Link href="/dashboard/merchants" aria-current={!bankReviewsOpen ? "page" : undefined}
        className={`border-b-2 px-3 py-2 text-sm font-medium ${bankReviewsOpen ? "border-transparent text-slate-500 hover:text-slate-800" : "border-[#071D59] text-[#071D59]"}`}>
        Merchant directory
      </Link>
      <Link href="/dashboard/merchants?view=bank-reviews" aria-current={bankReviewsOpen ? "page" : undefined}
        className={`border-b-2 px-3 py-2 text-sm font-medium ${bankReviewsOpen ? "border-[#071D59] text-[#071D59]" : "border-transparent text-slate-500 hover:text-slate-800"}`}>
        Bank reviews
      </Link>
    </nav>
    {bankReviewsOpen ? <BankReviewsTab permissions={permissions} /> : <MerchantDirectory permissions={permissions} />}
  </div>;
}

function MerchantDirectory({ permissions }: { permissions: string[] }) {
  const router = useRouter();
  const canManage = permissions.includes("merchants.manage");
  const canReview = permissions.includes("merchants.review");
  const rememberScroll = useRememberDirectoryScroll("merchants");
  const [updatesOpen, setUpdatesOpen] = React.useState(false);
  /* ---------- query state ---------- */
  const [{ tab, search, page, filters }, updateDirectory] = useDirectoryState("merchants", {
    tab: "verified" as MerchantStatus,
    search: "",
    page: 1,
    filters: { statuses: [] } as React.ComponentProps<typeof UserFilterPopover>["initial"],
  });
  const perPage = 8;

  /* ---------- filter popover ---------- */
  const filterBtnRef = React.useRef<HTMLButtonElement | null>(null);
  const [filterOpen, setFilterOpen] = React.useState(false);

  /* ---------- selection ---------- */
  const [selected, setSelected] = React.useState<string[]>([]);
  const hasSelection = selected.length > 0;
  const toggleOne = (id: string) =>
    setSelected((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const toggleAll = (ids: string[]) =>
    setSelected((p) => (p.length === ids.length ? [] : ids));

  /* ---------- row menu ---------- */
  const [menuOpen, setMenuOpen] = React.useState(false);
  const [menuCoords, setMenuCoords] = React.useState<{ top: number; left: number } | null>(null);
  const [menuMerchant, setMenuMerchant] = React.useState<Merchant | null>(null);
  const openRowMenu = (u: Merchant, btn: HTMLButtonElement) => {
    const r = btn.getBoundingClientRect();
    setMenuCoords({ top: r.bottom + 8, left: r.left - 320 + r.width }); // right aligned
    setMenuMerchant(u);
    setMenuOpen(true);
  };

  /* ---------- modals ---------- */
  const [docsOpen, setDocsOpen] = React.useState(false);
  const [docsLoading, setDocsLoading] = React.useState(false);
  const [docsError, setDocsError] = React.useState<string | null>(null);
  const [docsActionError, setDocsActionError] = React.useState<string | null>(null);
  const [current, setCurrent] = React.useState<Merchant | null>(null);
  const docsRequest = React.useRef(0);

  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [actionBusy, setActionBusy] = React.useState(false);
  const actionLock = React.useRef(false);
  const [confirmKind, setConfirmKind] =
    React.useState<"suspend" | "activate" | "approve" | "reject">("suspend");

  /* ---------- data ---------- */
  const [items, setItems] = React.useState<Merchant[]>([]);
  const [counts, setCounts] = React.useState<Record<MerchantStatus, number>>({
    verified: 0, pending: 0, rejected: 0, suspended: 0,
  });
  const [total, setTotal] = React.useState(0);
  const [totalPages, setTotalPages] = React.useState(1);
  const [safePage, setSafePage] = React.useState(1);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [version, setVersion] = React.useState(0);

  useRestoreDirectoryScroll("merchants", !loading);

  React.useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);

    Promise.allSettled([
      fetchMerchants({ tab, page, perPage, search, filters }),
      countMerchants(),
    ])
      .then(([list, nextCounts]) => {
        if (!alive) return;
        if (list.status === "fulfilled") { setItems(list.value.items); setTotal(list.value.total); setTotalPages(list.value.totalPages); setSafePage(list.value.page); }
        else { setItems([]); setTotal(0); setTotalPages(1); setSafePage(1); }
        if (nextCounts.status === "fulfilled") setCounts(nextCounts.value);
        const failure = [list, nextCounts].find((result) => result.status === "rejected");
        if (failure && failure.status === "rejected") setError(toUserError(failure.reason, "Some merchant data is unavailable. Refresh to try again."));
      })
      .catch((err) => {
        if (!alive) return;
        setItems([]);
        setTotal(0);
        setTotalPages(1);
        setSafePage(1);
        setError(toUserError(err, "Unable to load merchants"));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });

    return () => {
      alive = false;
    };
  }, [tab, page, perPage, search, filters, version]);

  /* ---------- keyboard esc to close flyouts ---------- */
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenuOpen(false);
        setFilterOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  /* ---------- helpers ---------- */
  const openConfirm = (kind: typeof confirmKind, m?: Merchant | null) => {
    setDocsActionError(null);
    if (m) {
      setCurrent(m);
      setSelected([]);
    }
    setConfirmKind(kind);
    setConfirmOpen(true);
  };

  const afterConfirmCloseAll = () => {
    setConfirmOpen(false);
    setDocsOpen(false);
    setMenuOpen(false);
    setSelected([]);
  };

  const openDocuments = async (m: Merchant) => {
    const request = ++docsRequest.current;
    setCurrent(m);
    setDocsOpen(true);
    setDocsLoading(true);
    setDocsError(null);
    setDocsActionError(null);
    try {
      const detailed = await fetchMerchantDetail(m.id);
      if (request === docsRequest.current) setCurrent(current => current?.id === m.id ? detailed : current);
    } catch (err) {
      if (request === docsRequest.current) setDocsError(toUserError(err, "Could not load the merchant documents. Try again."));
    } finally {
      if (request === docsRequest.current) setDocsLoading(false);
    }
  };

  const applyStatus = async (reason?: string) => {
    if (actionLock.current) return;
    const ids = selected.length ? selected : current ? [current.id] : [];
    if (!ids.length) return;
    actionLock.current = true;
    setActionBusy(true);
    const next: MerchantStatus =
      confirmKind === "approve" ? "verified" :
      confirmKind === "reject" ? "rejected" :
      confirmKind === "activate" ? "verified" : "suspended";

    try {
      await Promise.all(ids.map((id) => setMerchantStatus(id, next, reason)));
      afterConfirmCloseAll();
      setVersion((v) => v + 1);
    } catch (err: any) {
      const message = toUserError(err, "Unable to update merchant");
      if (docsOpen) setDocsActionError(message);
      else setError(message);
      setConfirmOpen(false);
    } finally {
      actionLock.current = false;
      setActionBusy(false);
    }
  };

  /* =============================== RENDER =============================== */
  return (
    <div className="bg-transparent">
      <div className="mb-4 flex justify-end">
        <button type="button" onClick={() => setUpdatesOpen(value => !value)}
          className="rounded-lg border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-[#071D59] hover:bg-gray-50">
          {updatesOpen ? "Hide profile updates" : "Profile updates"}
        </button>
      </div>
      {updatesOpen && <MerchantProfileUpdatesPanel />}
      {/* Tabs header */}
      <div className="mb-4">
        <Tabs active={tab} onChange={(tab) => { setSelected([]); updateDirectory({ tab, page: 1 }); }} counts={counts} />
      </div>

      {tab === "pending" && <div className="mb-4 flex flex-wrap items-start gap-3 rounded-2xl border border-[#D8E2F4] bg-[#EDF3FF] p-4 sm:p-5">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-[#071D59]"><ShieldCheck className="h-5 w-5" aria-hidden="true" /></span>
        <div className="min-w-0 flex-1"><h2 className="font-semibold text-[#071D59]">Merchant approvals</h2><p className="mt-1 text-sm text-[#475467]">Review the submitted business files, then approve or reject each merchant.</p></div>
        <span className="rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-[#071D59]">{loading ? "Loading…" : `${counts.pending} pending`}</span>
      </div>}

      {/* Search row with filter + icon-only bulk actions */}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-[520px] flex-1 basis-[280px]">
          <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input
            value={search}
            onChange={(e) => updateDirectory({ search: e.target.value, page: 1 })}
            placeholder="Search business name, email or phone"
            aria-label="Search merchants"
            className="h-[46px] w-full rounded-md border border-gray-200 bg-white pl-9 pr-12 text-sm placeholder:text-gray-400 focus:ring-1 focus:ring-slate-400"
          />
          <button
            ref={filterBtnRef}
            onClick={() => setFilterOpen((v) => !v)}
            className="absolute right-1 top-1/2 -translate-y-1/2 h-9 w-9 rounded-md bg-white border border-gray-200 hover:bg-gray-50 grid place-items-center"
            aria-label="Filter"
          >
            <Filter className="h-4 w-4 text-gray-500" />
          </button>
        </div>

        {/* Icon-only bulk actions conditioned by tab */}
        {canManage && <MerchantBulkActions
          tab={tab}
          disabled={!hasSelection}
          onSuspend={() => openConfirm("suspend")}
          onActivate={() => openConfirm("activate")}
        />}
      </div>

      {/* Card with table */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="border-b border-gray-200 px-4 py-3">
          {/* <div className="text-sm text-gray-500">
            Showing {(safePage - 1) * perPage + 1} to{" "}
            {Math.min(safePage * perPage, total)} of {total} entries
          </div> */}
        </div>

        {error && <div role="alert" className="flex flex-wrap items-center justify-between gap-2 px-6 py-3 text-sm text-red-700"><span>{error}</span><button type="button" onClick={() => setVersion((value) => value + 1)} className="font-semibold text-[#071D59] underline">Retry</button></div>}
        {loading && <TableLoadingState rows={6} columns={8} label="Loading merchants" />}

        {/* Table */}
        {!loading && <div className="overflow-x-auto overscroll-x-contain" tabIndex={0} aria-label="Merchants table, horizontally scrollable">
          <table className="w-full min-w-[980px] table-fixed divide-y divide-gray-200">
            <colgroup><col className="w-12"/><col className="w-[15%]"/><col className="w-[14%]"/><col className="w-[18%]"/><col className="w-[22%]"/><col className="w-[15%]"/><col className="w-[10%]"/><col className={tab === "pending" || tab === "rejected" ? "w-40" : "w-24"}/></colgroup>
            <thead className="bg-gray-50">
              <tr>
                <th className="sticky left-0 z-20 bg-gray-50 px-3 py-2.5">
                  <input
                    type="checkbox"
                    checked={
                      items.length > 0 &&
                      selected.length === items.map((i) => i.id).length
                    }
                    onChange={() => toggleAll(items.map((i) => i.id))}
                    aria-label="Select all merchants on this page"
                    className="rounded border-gray-300 text-blue-600 focus:ring-slate-400"
                  />
                </th>
                {[
                  "Business Name",
                  "Phone Number",
                  "Email Address",
                  "Business Address",
                  "Last Login Date",
                  "Service",
                  "",
                ].map((h) => (
                  <th
                    key={h}
                    className={`px-3 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider text-gray-500 ${h === "" ? "sticky right-0 z-20 bg-gray-50" : ""}`}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody className="bg-white divide-y divide-gray-200">
              {items.map((m) => (
                <tr
                  key={m.id}
                  className="group/row hover:bg-gray-50"
                >
                  <td className="sticky left-0 z-10 bg-white px-3 py-3 group-hover/row:bg-gray-50" data-stop>
                    <input
                      type="checkbox"
                      checked={selected.includes(m.id)}
                      onChange={() => toggleOne(m.id)}
                      aria-label={`Select ${m.businessName || "merchant"}`}
                      className="rounded border-gray-300 text-blue-600 focus:ring-slate-400"
                    />
                  </td>

                  <td className="px-3 py-3 text-sm font-medium text-gray-900">
                    <CopyableCell value={m.businessName} label="business name" />
                    {m.status === "pending" && <span className="mt-1 block text-xs font-normal text-gray-500">{m.onboardingSubmittedAt ? "Awaiting review" : "Setup in progress"}</span>}
                  </td>
                  <td className="px-3 py-3 text-sm text-gray-700">
                    <CopyableCell value={formatNigerianPhone(m.phoneNumber)} label="phone number" truncate={false} />
                  </td>
                  <td className="px-3 py-3 text-sm text-gray-700">
                    <CopyableCell value={m.email} label="email address" />
                  </td>
                  <td className="px-3 py-3 text-sm text-gray-700">
                    <CopyableCell value={m.address} label="business address" lines={2} />
                  </td>
                  <td className="px-3 py-3 text-sm text-gray-700">
                    <CopyableCell value={m.lastLoginDate} label="last login date" truncate={false} />
                  </td>
                  <td className="px-3 py-3 text-sm text-gray-900">
                    <CopyableCell value={m.serviceTier} label="service tier" truncate={false} />
                  </td>

                  <td className="sticky right-0 z-10 bg-white px-3 py-3 text-sm group-hover/row:bg-gray-50" data-stop>
                    <div className="flex items-center justify-end gap-1">
                    {(tab === "pending" || tab === "rejected") && <button type="button" onClick={() => void openDocuments(m)} aria-label={`${canReview ? "Review" : "View files for"} ${m.businessName}`} className="min-h-9 rounded-lg bg-[#071D59] px-3 text-xs font-semibold text-white hover:bg-[#102C7A]">{canReview ? "Review" : "View files"}</button>}
                    <AccountProfileLink directory="merchants" id={m.id} name={m.businessName} />
                    <button
                      type="button"
                      className="grid h-9 w-9 place-items-center rounded-md border border-gray-200 hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-slate-400"
                      onClick={(e) => openRowMenu(m, e.currentTarget)}
                      aria-label="Row actions"
                    >
                      <MoreHorizontal className="h-4 w-4 text-gray-600" />
                    </button>
                    </div>
                  </td>
                </tr>
              ))}
              {items.length === 0 && <tr><td colSpan={8} className="px-6 py-12 text-center text-sm text-gray-500">{error ? "Merchant data is unavailable. Refresh to try again." : "No merchants match the current search and filters."}</td></tr>}
            </tbody>
          </table>
        </div>}

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-gray-200 px-4 py-3">
          <span className="text-sm text-gray-500">
            Showing {total === 0 ? 0 : (safePage - 1) * perPage + 1} to{" "}
            {Math.min(safePage * perPage, total)} of {total} entries
          </span>
          <Pagination page={safePage} totalPages={totalPages} onChange={(page) => updateDirectory({ page })} />
        </div>
      </div>

      {/* Filter popover (reuse your existing) */}
      <div data-no-close>
        <UserFilterPopover
          open={filterOpen}
          anchorRef={filterBtnRef}
          initial={filters}
          onClose={() => setFilterOpen(false)}
          onApply={(next) => {
            updateDirectory({ filters: next, page: 1 });
            setFilterOpen(false);
          }}
        />
      </div>

      {/* Row action menu (3 options; last varies by status) */}
      <MerchantRowMenu
        open={menuOpen}
        anchor={menuCoords}
        status={(menuMerchant?.status ?? "verified") as MerchantStatus}
        submitted={!!menuMerchant?.onboardingSubmittedAt}
        canManage={canManage}
        canReview={canReview}
        onClose={() => setMenuOpen(false)}
        onViewProfile={() => {
          if (!menuMerchant) return;
          rememberScroll();
          router.push(`/dashboard/merchants/${encodeURIComponent(menuMerchant.id)}`);
        }}
        onUpgrade={() => {
          // TODO: navigate/show upgrade UI
        }}
        onViewDocs={() => {
          if (menuMerchant) void openDocuments(menuMerchant);
        }}
        onSuspend={() => openConfirm("suspend", menuMerchant!)}
        onActivate={() => openConfirm("activate", menuMerchant!)}
        onReject={() => openConfirm("reject", menuMerchant!)}
      />

      {/* Docs modal (Pending/Rejected) */}
      <MerchantDocumentsModal
        open={docsOpen && !!current}
        onClose={() => { if (confirmOpen) return; docsRequest.current += 1; setDocsOpen(false); }}
        merchant={current ?? undefined}
        canReview={canReview}
        canApprove={canManage && canReview}
        loading={docsLoading}
        loadError={docsError}
        actionError={docsActionError}
        onRetry={() => { if (current) void openDocuments(current); }}
        onApprove={() => openConfirm("approve", current!)}
        onReject={() => openConfirm("reject", current!)}
      />

      {/* Stacked confirm modal (closes both on confirm) */}
      <ConfirmMerchantActionModal
        open={confirmOpen}
        kind={confirmKind}
        busy={actionBusy}
        count={selected.length || 1}
        requireRejectReason
        onCancel={() => setConfirmOpen(false)}
        onConfirm={applyStatus}
      />
    </div>
  );
}
