interface NoDataBannerProps {
  title: string;
  message: React.ReactNode;
}

export function NoDataBanner({ title, message }: NoDataBannerProps) {
  return (
    <div
      className="rounded-xl p-5 mb-3.5"
      style={{ background: "rgba(239,159,39,0.12)", border: "1px solid rgba(239,159,39,0.35)" }}
    >
      <div className="flex items-start gap-3">
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="#EF9F27"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="shrink-0 mt-0.5"
        >
          <circle cx="12" cy="12" r="10" />
          <line x1="12" y1="8" x2="12" y2="12" />
          <line x1="12" y1="16" x2="12.01" y2="16" />
        </svg>
        <div>
          <div className="text-sm font-medium" style={{ color: "var(--text)" }}>{title}</div>
          <div className="text-[12px] mt-1 leading-relaxed" style={{ color: "var(--text-dim)" }}>{message}</div>
        </div>
      </div>
    </div>
  );
}
