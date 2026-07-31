"use client";

import { useState } from "react";
import { ImportStaffModal } from "./import-staff-modal";

export function StaffImportActions({
  entitlementByRank,
}: {
  entitlementByRank: Record<string, number>;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-brand-light shadow-sm"
      >
        Import from Excel
      </button>
      {open && (
        <ImportStaffModal
          entitlementByRank={entitlementByRank}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
