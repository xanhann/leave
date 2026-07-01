"use client";

export function PrintButton() {
  return (
    <button
      onClick={() => window.print()}
      className="rounded-md bg-brand-dark px-4 py-2 text-sm font-semibold text-white hover:bg-brand-mid"
    >
      Print / Save as PDF
    </button>
  );
}
