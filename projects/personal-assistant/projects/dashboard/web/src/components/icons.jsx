// Inline SVGs copied from the original static page so card headers stay identical.
const base = {
  viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
  strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round',
};

export const CalendarIcon = () => (
  <svg {...base}>
    <rect x="3" y="5" width="18" height="16" rx="2" />
    <line x1="16" y1="3" x2="16" y2="7" />
    <line x1="8" y1="3" x2="8" y2="7" />
    <line x1="3" y1="10" x2="21" y2="10" />
  </svg>
);

// Bell, matching the original Needs Attention header.
export const AlertIcon = () => (
  <svg {...base}>
    <path d="M6 8a6 6 0 0 1 12 0c0 5 2 6 2 6H4s2-1 2-6" />
    <path d="M9 20a3 3 0 0 0 6 0" />
  </svg>
);

export const CheckIcon = () => (
  <svg {...base}>
    <circle cx="12" cy="12" r="9" />
    <path d="M8 12.5l2.5 2.5L16 9.5" />
  </svg>
);

export const GlobeIcon = () => (
  <svg {...base}>
    <circle cx="12" cy="12" r="9" />
    <line x1="2" y1="12" x2="22" y2="12" />
    <path d="M12 3a15 15 0 0 1 0 18a15 15 0 0 1 0-18z" />
  </svg>
);

export const ChipIcon = () => (
  <svg {...base}>
    <rect x="7" y="7" width="10" height="10" rx="1.5" />
    <line x1="12" y1="2" x2="12" y2="7" />
    <line x1="12" y1="17" x2="12" y2="22" />
    <line x1="2" y1="12" x2="7" y2="12" />
    <line x1="17" y1="12" x2="22" y2="12" />
  </svg>
);

export const ChartIcon = () => (
  <svg {...base}>
    <polyline points="3,17 9,11 13,15 21,6" />
    <polyline points="15,6 21,6 21,12" />
  </svg>
);

// New card, so a new icon: stacked layers for the combined "Everything Else".
export const LayersIcon = () => (
  <svg {...base}>
    <polygon points="12 3 21 8 12 13 3 8 12 3" />
    <polyline points="3 13 12 18 21 13" />
  </svg>
);
