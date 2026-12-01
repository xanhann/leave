"use client";

export function PrintButton() {
  return (
    <button
      onClick={() => window.print()}
      className="rounded-lg bg-brand-primary shadow-sm px-4 py-2 text-sm font-semibold text-white hover:bg-brand-primary-hover"
    >
      Print / Save as PDF
    </button>
  );
}
