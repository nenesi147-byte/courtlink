// Simple line icons. They take the color of the text around them.

const base = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
}

export function Logo({ size = 28 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden="true">
      <circle cx="14" cy="14" r="12.5" fill="#EE6730" stroke="#111111" strokeWidth="2" />
      <path d="M14 1.5V26.5M1.5 14H26.5M5 5.5C9 9 9 19 5 22.5M23 5.5C19 9 19 19 23 22.5" stroke="#111111" strokeWidth="1.8" fill="none" />
    </svg>
  )
}

export const SearchIcon = (p) => (
  <svg width="22" height="22" viewBox="0 0 24 24" {...base} {...p}>
    <circle cx="11" cy="11" r="7" />
    <path d="M20 20l-4-4" />
  </svg>
)

export const PinIcon = (p) => (
  <svg width="22" height="22" viewBox="0 0 24 24" {...base} {...p}>
    <path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" />
    <circle cx="12" cy="9.5" r="2.5" />
  </svg>
)

export const PlusIcon = (p) => (
  <svg width="22" height="22" viewBox="0 0 24 24" {...base} {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 8v8M8 12h8" />
  </svg>
)

export const ChatIcon = (p) => (
  <svg width="22" height="22" viewBox="0 0 24 24" {...base} {...p}>
    <path d="M20 15a2 2 0 0 1-2 2H8l-4 4V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2z" />
  </svg>
)

export const PersonIcon = (p) => (
  <svg width="22" height="22" viewBox="0 0 24 24" {...base} {...p}>
    <circle cx="12" cy="8" r="4" />
    <path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" />
  </svg>
)

export const SettingsIcon = (p) => (
  <svg width="20" height="20" viewBox="0 0 24 24" {...base} {...p}>
    <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
    <circle cx="16" cy="7" r="2" />
    <circle cx="10" cy="17" r="2" />
  </svg>
)

export const KeyboardIcon = (p) => (
  <svg width="20" height="20" viewBox="0 0 24 24" {...base} {...p}>
    <rect x="3" y="6" width="18" height="12" rx="2" />
    <path d="M7 10h.01M11 10h.01M15 10h.01M8 14h8" />
  </svg>
)

export const MoonIcon = (p) => (
  <svg width="20" height="20" viewBox="0 0 24 24" {...base} {...p}>
    <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
  </svg>
)

export const SunIcon = (p) => (
  <svg width="20" height="20" viewBox="0 0 24 24" {...base} {...p}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </svg>
)

export const BackIcon = (p) => (
  <svg width="20" height="20" viewBox="0 0 24 24" {...base} strokeWidth={2.2} {...p}>
    <path d="M15 18l-6-6 6-6" />
  </svg>
)

export const CloseIcon = (p) => (
  <svg width="18" height="18" viewBox="0 0 24 24" {...base} strokeWidth={2.2} {...p}>
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
)

export const FilterIcon = (p) => (
  <svg width="16" height="16" viewBox="0 0 24 24" {...base} strokeWidth={2.2} {...p}>
    <path d="M4 6h16M7 12h10M10 18h4" />
  </svg>
)

export const LockIcon = (p) => (
  <svg width="18" height="18" viewBox="0 0 24 24" {...base} {...p}>
    <rect x="5" y="11" width="14" height="10" rx="2" />
    <path d="M8 11V8a4 4 0 0 1 8 0v3" />
  </svg>
)

export const ChevronIcon = (p) => (
  <svg width="18" height="18" viewBox="0 0 24 24" {...base} {...p}>
    <path d="M9 6l6 6-6 6" />
  </svg>
)

export const ShieldIcon = (p) => (
  <svg width="20" height="20" viewBox="0 0 24 24" {...base} {...p}>
    <path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6l7-3z" />
    <path d="M9 12l2 2 4-4" />
  </svg>
)

export const FeedbackIcon = (p) => (
  <svg width="20" height="20" viewBox="0 0 24 24" {...base} {...p}>
    <path d="M4 10v4h3l8 4V6l-8 4H4z" />
    <path d="M18.5 9.5a4 4 0 0 1 0 5" />
    <path d="M8 14.5V19h2.5" />
  </svg>
)

export const EditIcon = (p) => (
  <svg width="20" height="20" viewBox="0 0 24 24" {...base} {...p}>
    <path d="M4 20h4L19 9l-4-4L4 16v4z" />
    <path d="M13 7l4 4" />
  </svg>
)

export const LogOutIcon = (p) => (
  <svg width="20" height="20" viewBox="0 0 24 24" {...base} {...p}>
    <path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4" />
    <path d="M15 16l4-4-4-4M19 12H9" />
  </svg>
)

// Installing on a computer: a screen with an arrow coming down into it.
export const ComputerIcon = (p) => (
  <svg width="20" height="20" viewBox="0 0 24 24" {...base} {...p}>
    <rect x="2.5" y="3.5" width="19" height="13" rx="2" />
    <path d="M8.5 20.5h7M12 16.5v4" />
    <path d="M12 6.5v6M9.5 10l2.5 2.5 2.5-2.5" />
  </svg>
)

export const PhoneIcon = (p) => (
  <svg width="20" height="20" viewBox="0 0 24 24" {...base} {...p}>
    <rect x="7" y="2.5" width="10" height="19" rx="2.5" />
    <path d="M11 18.5h2" />
  </svg>
)

// The iPhone Share button: a box with an arrow pointing up out of it.
export const ShareIcon = (p) => (
  <svg width="18" height="18" viewBox="0 0 24 24" {...base} {...p}>
    <path d="M12 3v12M8 7l4-4 4 4" />
    <path d="M7 10H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2h-1" />
  </svg>
)

export const MoreIcon = (p) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" stroke="none" {...p}>
    <circle cx="5" cy="12" r="1.9" />
    <circle cx="12" cy="12" r="1.9" />
    <circle cx="19" cy="12" r="1.9" />
  </svg>
)

export const ReplyIcon = (p) => (
  <svg width="20" height="20" viewBox="0 0 24 24" {...base} strokeWidth={2} {...p}>
    <path d="M9 14L4 9l5-5" />
    <path d="M4 9h10a6 6 0 0 1 6 6v4" />
  </svg>
)

export const CopyIcon = (p) => (
  <svg width="20" height="20" viewBox="0 0 24 24" {...base} strokeWidth={2} {...p}>
    <rect x="9" y="9" width="12" height="12" rx="2" />
    <path d="M5 15V5a2 2 0 0 1 2-2h10" />
  </svg>
)

export const ForwardIcon = (p) => (
  <svg width="20" height="20" viewBox="0 0 24 24" {...base} strokeWidth={2} {...p}>
    <path d="M15 14l5-5-5-5" />
    <path d="M20 9H10a6 6 0 0 0-6 6v4" />
  </svg>
)

export const SelectIcon = (p) => (
  <svg width="20" height="20" viewBox="0 0 24 24" {...base} strokeWidth={2} {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M8 12.5l2.5 2.5L16 9.5" />
  </svg>
)

export const TrashIcon = (p) => (
  <svg width="20" height="20" viewBox="0 0 24 24" {...base} strokeWidth={2} {...p}>
    <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
  </svg>
)

export const BallIcon = (p) => (
  <svg width="22" height="22" viewBox="0 0 24 24" {...base} strokeWidth={1.8} {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M3 12h18M12 3v18M5.6 5.6c3.2 3 3.2 9.8 0 12.8M18.4 5.6c-3.2 3-3.2 9.8 0 12.8" />
  </svg>
)

export const PhotoIcon = (p) => (
  <svg width="22" height="22" viewBox="0 0 24 24" {...base} strokeWidth={1.8} {...p}>
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <circle cx="9" cy="10" r="1.6" />
    <path d="M21 16l-5-5-8 8" />
  </svg>
)
