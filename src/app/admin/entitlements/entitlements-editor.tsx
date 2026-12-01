"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { RankEntitlement } from "@/lib/data/entitlements";
import { saveRankEntitlements, applyRankEntitlement } from "@/app/actions/entitlements";
import { inputClasses } from "@/components/form-field";
import { formatDateTime } from "@/lib/format";

interface Props {
  entitlements: RankEntitlement[];
}

export function EntitlementsEditor({ entitlements }: Props) {
  const router = useRouter();

  const [draft, setDraft] = useState<Record<string, string>>(() =>
    Object.fromEntries(entitlements.map((e) => [e.rank, String(e.days)]))
  );
  const [saving, setSaving] = useState(false);
  const [applying, setApplying] = useState<string | null>(null);
  const [confirmRank, setConfirmRank] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const savedByRank = useMemo(
    () => Object.fromEntries(entitlements.map((e) => [e.rank, e.days])),
    [entitlements]
  );

  const dirtyRanks = entitlements
    .filter((e) => draft[e.rank] !== String(savedByRank[e.rank]))
    .map((e) => e.rank);
  const hasUnsaved = dirtyRanks.length > 0;

  const invalid = Object.entries(draft).filter(([, v]) => {
    const n = Number(v);
    return v.trim() === "" || !Number.isInteger(n) || n < 0 || n > 366;
  });

  function flash(message: string) {
    setNotice(message);
    setTimeout(() => setNotice(null), 6000);
  }

  async function handleSave() {
    setError(null);
    if (invalid.length > 0) {
      setError("Every rank needs a whole number of days between 0 and 366.");
      return;
    }
    setSaving(true);
    const result = await saveRankEntitlements(
      entitlements.map((e) => ({ rank: e.rank, days: Number(draft[e.rank]) }))
    );
    setSaving(false);
    if (!result.success) {
      setError(result.error);
      return;
    }
    flash("Saved. New staff will get these figures — use Apply to move existing staff.");
    router.refresh();
  }

  async function handleApply(rank: string) {
    setError(null);
    setConfirmRank(null);
    setApplying(rank);
    const result = await applyRankEntitlement(rank);
    setApplying(null);
    if (!result.success) {
      setError(result.error);
      return;
    }
    flash(
      result.affected === 0
        ? `No changes — every ${rank} was already on that figure.`
        : `Updated ${result.affected} ${result.affected === 1 ? "person" : "people"} holding the rank of ${rank}.`
    );
    router.refresh();
  }

  const pending = entitlements.find((e) => e.rank === confirmRank);

  return (
    <div className="flex flex-col gap-5">
      {notice && (
        <div className="rounded-md border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-200/80 bg-white shadow-sm">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="border-b border-slate-200 bg-brand-light">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                Rank
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                Days
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                Staff
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                Last changed
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                Existing staff
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {entitlements.map((e) => {
              const isDirty = draft[e.rank] !== String(savedByRank[e.rank]);
              return (
                <tr key={e.rank} className="transition-colors hover:bg-brand-tint/60">
                  <td className="px-4 py-3 font-medium text-slate-900">
                    {e.rank}
                    {e.isLegacy && (
                      <span className="ml-2 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700">
                        legacy rank
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <input
                      type="number"
                      min={0}
                      max={366}
                      aria-label={`Annual leave days for ${e.rank}`}
                      className={`${inputClasses} w-24 ${isDirty ? "border-amber-400 bg-amber-50" : ""}`}
                      value={draft[e.rank] ?? ""}
                      onChange={(ev) =>
                        setDraft((prev) => ({ ...prev, [e.rank]: ev.target.value }))
                      }
                    />
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {e.staffCount}
                    {e.outOfStepCount > 0 && (
                      <span className="ml-2 text-xs text-amber-700">
                        {e.outOfStepCount} on a different figure
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">
                    {e.updatedAt ? (
                      <>
                        {formatDateTime(e.updatedAt)}
                        {e.updatedBy && <div className="text-slate-400">by {e.updatedBy}</div>}
                      </>
                    ) : (
                      <span className="text-slate-400 italic">never</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      disabled={
                        isDirty || applying === e.rank || e.staffCount === 0 || e.outOfStepCount === 0
                      }
                      onClick={() => setConfirmRank(e.rank)}
                      title={
                        isDirty
                          ? "Save your change before applying it"
                          : e.staffCount === 0
                            ? "Nobody holds this rank"
                            : e.outOfStepCount === 0
                              ? "Everyone is already on this figure"
                              : undefined
                      }
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-brand-tint/60 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {applying === e.rank ? "Applying…" : "Apply to existing"}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between gap-4">
        <p className="text-xs text-slate-500">
          {hasUnsaved
            ? `Unsaved changes to ${dirtyRanks.length} rank${dirtyRanks.length === 1 ? "" : "s"}.`
            : "All changes saved."}
        </p>
        <button
          type="button"
          onClick={handleSave}
          disabled={saving || !hasUnsaved || invalid.length > 0}
          className="rounded-lg bg-brand-primary shadow-sm shadow-indigo-500/25 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-primary-hover disabled:opacity-50"
        >
          {saving ? "Saving…" : "Save Changes"}
        </button>
      </div>

      {/* Confirmation — this overwrites bespoke figures, so state the blast radius. */}
      {pending && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-2xl">
            <h2 className="text-base font-semibold text-slate-900">
              Apply {pending.days} days to all {pending.rank}s?
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              This sets the annual entitlement to{" "}
              <span className="font-semibold">{pending.days} days</span> for{" "}
              <span className="font-semibold">
                {pending.outOfStepCount}{" "}
                {pending.outOfStepCount === 1 ? "person" : "people"}
              </span>{" "}
              holding the rank of {pending.rank}.
            </p>
            <p className="mt-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              Anyone in that group who was given a different figure on their own record will be
              overwritten. This cannot be undone.
            </p>
            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmRank(null)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-brand-tint/60"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleApply(pending.rank)}
                className="rounded-lg bg-brand-primary shadow-sm shadow-indigo-500/25 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-primary-hover"
              >
                Apply to {pending.outOfStepCount}{" "}
                {pending.outOfStepCount === 1 ? "person" : "people"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
