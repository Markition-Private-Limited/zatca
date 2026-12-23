const base = { width: 19, height: 19, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' };

export const IconDashboard = (p) => (
  <svg {...base} {...p}>
    <rect x="3" y="3" width="8" height="8" rx="1.5" />
    <rect x="13" y="3" width="8" height="5" rx="1.5" />
    <rect x="13" y="11" width="8" height="10" rx="1.5" />
    <rect x="3" y="14" width="8" height="7" rx="1.5" />
  </svg>
);

export const IconInvoices = (p) => (
  <svg {...base} {...p}>
    <path d="M6 2.5h9l3 3V21a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V3.5a1 1 0 0 1 1-1Z" />
    <path d="M9 9h6M9 13h6M9 17h3" />
  </svg>
);

export const IconCustomers = (p) => (
  <svg {...base} {...p}>
    <circle cx="9" cy="8" r="3.2" />
    <path d="M3 20c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5" />
    <circle cx="17.5" cy="8.5" r="2.5" />
    <path d="M15.8 14.8c2.6.4 4.2 2.3 4.2 5.2" />
  </svg>
);

export const IconItems = (p) => (
  <svg {...base} {...p}>
    <path d="M3.5 7.5 12 3l8.5 4.5L12 12 3.5 7.5Z" />
    <path d="M3.5 7.5V16L12 20.5 20.5 16V7.5" />
    <path d="M12 12v8.5" />
  </svg>
);

export const IconReports = (p) => (
  <svg {...base} {...p}>
    <path d="M4 21V9M12 21V3M20 21v-7" />
    <path d="M2.5 21h19" />
  </svg>
);

export const IconShield = (p) => (
  <svg {...base} {...p}>
    <path d="M12 2.5 19.5 6v6c0 5-3.2 8.3-7.5 9.5C7.7 20.3 4.5 17 4.5 12V6L12 2.5Z" />
    <path d="m9 12 2 2 4-4" />
  </svg>
);

export const IconMore = (p) => (
  <svg {...base} strokeWidth={3} {...p}>
    <path d="M5 12h.01M12 12h.01M19 12h.01" />
  </svg>
);

export const IconArrowRight = (p) => (
  <svg {...base} {...p}>
    <path d="M4 12h15m-6-6 6 6-6 6" />
  </svg>
);

export const IconGear = (p) => (
  <svg {...base} {...p}>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 13a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V19a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 17.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 13a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 7a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 2.6a1.65 1.65 0 0 0 1-1.51V1a2 2 0 1 1 4 0v.09A1.65 1.65 0 0 0 15 2.6a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 7a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
  </svg>
);

export const IconTeam = (p) => (
  <svg {...base} {...p}>
    <circle cx="8" cy="7.5" r="3" />
    <circle cx="16" cy="7.5" r="3" />
    <path d="M2.5 20c0-3 2.5-5 5.5-5s5.5 2 5.5 5" />
    <path d="M12.5 15c2.8.2 4.5 2.1 4.5 5" />
  </svg>
);

export const IconHelp = (p) => (
  <svg {...base} {...p}>
    <circle cx="12" cy="12" r="9.5" />
    <path d="M9.2 9.3a2.8 2.8 0 0 1 5.4.9c0 1.9-2.4 1.7-2.5 3.6" />
    <circle cx="12" cy="17" r="0.6" fill="currentColor" stroke="none" />
  </svg>
);

export const IconBell = (p) => (
  <svg {...base} {...p}>
    <path d="M6 9.5a6 6 0 0 1 12 0c0 4.5 1.5 6 1.5 6h-15s1.5-1.5 1.5-6Z" />
    <path d="M10 19a2.2 2.2 0 0 0 4 0" />
  </svg>
);

export const IconCalendar = (p) => (
  <svg {...base} {...p}>
    <rect x="3" y="4.5" width="18" height="16" rx="2" />
    <path d="M3 9.5h18M8 2.5v4M16 2.5v4" />
  </svg>
);

export const IconChevronDown = (p) => (
  <svg {...base} {...p}>
    <path d="m6 9 6 6 6-6" />
  </svg>
);

export const IconPlus = (p) => (
  <svg {...base} {...p}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);

export const IconCheck = (p) => (
  <svg {...base} {...p}>
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </svg>
);

export const IconSearch = (p) => (
  <svg {...base} {...p}>
    <path d="M15 15l5 5m-3-10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z" />
  </svg>
);

export const IconDownload = (p) => (
  <svg {...base} {...p}>
    <path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5" />
  </svg>
);

export const IconPencil = (p) => (
  <svg {...base} {...p}>
    <path d="m14 6 4 4M4 20l4.5-1 11-11a2.8 2.8 0 0 0-4-4l-11 11z" />
  </svg>
);

export const IconTrash = (p) => (
  <svg {...base} {...p}>
    <path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5" />
  </svg>
);

export const IconRestore = (p) => (
  <svg {...base} {...p}>
    <path d="M4 4v6h6M4.5 10a8 8 0 1 1 .5 6" />
  </svg>
);
