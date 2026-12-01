interface LogoProps {
  variant?: "full" | "compact" | "icon";
  iconSize?: number;
  /** Text colour scheme: "light" for dark backgrounds (nav), "dark" for light ones. */
  tone?: "light" | "dark";
}

function LogoIcon({ size = 40 }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      {/* Solid fills rather than a gradient: an SVG gradient is referenced by
          id, and the logo appears more than once on some pages (sometimes in a
          hidden panel), which breaks the reference. */}
      <rect width="48" height="48" rx="12" fill="#1e3a8a" />
      <path d="M0 12 A12 12 0 0 1 12 0 H36 A12 12 0 0 1 48 12 V22 C34 26 16 22 0 30 Z" fill="white" fillOpacity="0.1" />
      <rect x="7" y="7" width="34" height="34" rx="9" fill="white" fillOpacity="0.1" />
      <path
        d="M14 25 L21.5 32.5 L34.5 17"
        stroke="white"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="36.5" cy="11.5" r="3.5" fill="var(--color-brand-accent)" />
    </svg>
  );
}

export function Logo({ variant = "full", iconSize = 40, tone = "light" }: LogoProps) {
  if (variant === "icon") return <LogoIcon size={iconSize} />;

  return (
    <div className="flex items-center gap-3">
      <LogoIcon size={iconSize} />
      <div className="flex flex-col leading-none">
        <span className="font-semibold tracking-tight" style={{ fontSize: iconSize * 0.45 }}>
          <span className={tone === "light" ? "text-white" : "text-slate-900"}>IS</span>
          <span className={tone === "light" ? "text-brand-accent" : "text-brand-primary"}>Audit</span>
        </span>
        {variant === "full" && (
          <span
            className={`mt-1 font-medium uppercase tracking-[0.16em] ${tone === "light" ? "text-slate-200/70" : "text-slate-500"}`}
            style={{ fontSize: iconSize * 0.2 }}
          >
            Information Systems Audit
          </span>
        )}
      </div>
    </div>
  );
}
