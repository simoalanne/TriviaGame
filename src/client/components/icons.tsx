const stroke = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

export const CopyIcon = () => (
  <svg viewBox="0 0 24 24" {...stroke} aria-hidden>
    <rect x="9" y="9" width="12" height="12" rx="2" />
    <path d="M5 15V5a2 2 0 0 1 2-2h10" />
  </svg>
);

export const LeaveIcon = () => (
  <svg viewBox="0 0 24 24" {...stroke} aria-hidden>
    <path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M9 8l-4 4 4 4M5 12h11" />
  </svg>
);

export const CheckIcon = ({ size = 11 }: { size?: number }) => (
  <svg
    viewBox="0 0 12 12"
    width={size}
    height={size}
    fill="none"
    stroke="currentColor"
    strokeWidth={2.4}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    <path d="M2.5 6.5l2.3 2.3 4.7-5" />
  </svg>
);

export const PauseIcon = () => (
  <svg viewBox="0 0 12 12" width={12} height={12} fill="currentColor" aria-hidden>
    <rect x="2" y="1" width="3" height="10" rx="1" />
    <rect x="7" y="1" width="3" height="10" rx="1" />
  </svg>
);

export const PlayIcon = () => (
  <svg viewBox="0 0 12 12" width={12} height={12} fill="currentColor" aria-hidden>
    <path d="M3 1.5v9l7.5-4.5z" />
  </svg>
);

export const ArrowIcon = () => (
  <svg
    viewBox="0 0 24 24"
    width={16}
    height={16}
    fill="none"
    stroke="currentColor"
    strokeWidth={2.5}
    aria-hidden
  >
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);

export const GlobeIcon = () => (
  <svg viewBox="0 0 24 24" {...stroke} aria-hidden>
    <circle cx="12" cy="12" r="9" />
    <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
  </svg>
);

export const SettingsIcon = () => (
  <svg viewBox="0 0 24 24" {...stroke} aria-hidden>
    <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12" />
    <circle cx="16" cy="6" r="2" />
    <circle cx="10" cy="12" r="2" />
    <circle cx="18" cy="18" r="2" />
  </svg>
);

export const CloseIcon = () => (
  <svg viewBox="0 0 24 24" {...stroke} aria-hidden>
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
);

export const CrownIcon = () => (
  <svg viewBox="0 0 12 12" width={9} height={9} fill="currentColor" aria-hidden>
    <path d="M1 4l2.5 2L6 2l2.5 4L11 4l-1 6H2z" />
  </svg>
);

export const FlagIcon = () => (
  <svg viewBox="0 0 24 24" {...stroke} aria-hidden>
    <path d="M5 21V4M5 4h11l-2 4 2 4H5" />
  </svg>
);

export const CardIcon = () => (
  <svg viewBox="0 0 24 24" {...stroke} aria-hidden>
    <rect x="5" y="3" width="14" height="18" rx="2.5" />
    <path d="M9 8h6M9 12h6" />
  </svg>
);

export const SoundIcon = () => (
  <svg viewBox="0 0 24 24" width={26} height={26} {...stroke} aria-hidden>
    <path d="M11 5 6 9H3v6h3l5 4zM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />
  </svg>
);

export const RulesIcon = () => (
  <svg viewBox="0 0 24 24" {...stroke} aria-hidden>
    <circle cx="12" cy="12" r="9" />
    <path d="M9.5 9.5a2.5 2.5 0 0 1 4.9.7c0 1.7-2.4 2.1-2.4 3.6M12 17h.01" />
  </svg>
);

export const InfoIcon = () => (
  <svg viewBox="0 0 24 24" width={14} height={14} {...stroke} strokeWidth={2.5} aria-hidden>
    <path d="M12 11v6M12 7h.01" />
  </svg>
);
