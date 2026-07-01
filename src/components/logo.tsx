interface LogoProps {
  variant?: "full" | "compact" | "icon";
  iconSize?: number;
}

function LogoIcon({ size = 40 }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none">
      <rect width="48" height="48" rx="11" fill="#163328" />
      <rect x="7" y="7" width="34" height="34" rx="8" fill="white" fillOpacity="0.12" />
      <path
        d="M13 25 L21 33 L35 17"
        stroke="white"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Logo({ variant = "full", iconSize = 40 }: LogoProps) {
  if (variant === "icon") return <LogoIcon size={iconSize} />;

  return (
    <div className="flex items-center gap-3">
      <LogoIcon size={iconSize} />
      <div className="flex flex-col leading-none">
        <span className="font-bold tracking-tight" style={{ fontSize: iconSize * 0.45 }}>
          <span className="text-white">IS</span>
          <span style={{ color: "#3db86c" }}>Audit</span>
        </span>
        {variant === "full" && (
          <span
            className="mt-0.5 font-medium uppercase tracking-[0.15em] text-green-300/70"
            style={{ fontSize: iconSize * 0.2 }}
          >
            Information Systems Audit
          </span>
        )}
      </div>
    </div>
  );
}
