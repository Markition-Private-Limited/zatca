const base = { width: 19, height: 19, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' };

export const IconDashboard = (p) => (
  <svg {...base} strokeWidth={1.65} {...p}>
    <path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z" />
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
  <svg {...base} strokeWidth={1.65} {...p}>
    <path d="m12 3 9 5v8l-9 5-9-5V8zM3 8l9 5 9-5m-9 5v8M7.5 5.5l9 5" />
  </svg>
);

export const IconReports = (p) => (
  <svg {...base} strokeWidth={1.65} {...p}>
    <path d="M4 4v16h16M8 15v-4m5 4V7m5 8v-6" />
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
  <svg {...base} {...p} data-flip="">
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

export const IconWallet = (p) => (
  <svg {...base} strokeWidth={1.65} {...p}>
    <path d="M3 6h16v14H3zM3 6l13-3v3m3 6h-5v4h5" />
  </svg>
);

export const IconPercent = (p) => (
  <svg {...base} strokeWidth={1.65} {...p}>
    <path d="m5 19 14-14M9 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm10 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z" />
  </svg>
);

export const IconDocument = (p) => (
  <svg {...base} strokeWidth={1.65} {...p}>
    <path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6M9 16h6" />
  </svg>
);

export const IconUsers = (p) => (
  <svg {...base} strokeWidth={1.65} {...p}>
    <path d="M16 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2M19 21v-2a4 4 0 0 0-3-4M16 3a4 4 0 0 1 0 8M13.5 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z" />
  </svg>
);

export const IconTrend = (p) => (
  <svg {...base} strokeWidth={1.65} {...p}>
    <path d="m3 16 6-6 4 4 7-8m-5 0h5v5" />
  </svg>
);

export const IconBuilding = (p) => (
  <svg {...base} strokeWidth={1.65} {...p}>
    <path d="M4 21V4h10v17M14 9h6v12M3 21h18M8 8h2M8 12h2M8 16h2M17 13h.01M17 17h.01" />
  </svg>
);

export const IconPerson = (p) => (
  <svg {...base} strokeWidth={1.65} {...p}>
    <path d="M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2" />
  </svg>
);

export const IconMenu = (p) => (
  <svg {...base} {...p}>
    <path d="M4 7h16M4 12h16M4 17h16" />
  </svg>
);

export const IconArrowLeft = (p) => (
  <svg {...base} {...p} data-flip="">
    <path d="M20 12H5m6-6-6 6 6 6" />
  </svg>
);

export const IconEye = (p) => (
  <svg {...base} {...p}>
    <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

export const IconPrinter = (p) => (
  <svg {...base} {...p}>
    <path d="M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v7H6z" />
  </svg>
);

export const IconFileMinus = (p) => (
  <svg {...base} {...p}>
    <path d="M6 3h8l4 4v14H6zM14 3v5h4M9 14h6" />
  </svg>
);

export const IconFilePlus = (p) => (
  <svg {...base} {...p}>
    <path d="M6 3h8l4 4v14H6zM14 3v5h4M9 14h6M12 11v6" />
  </svg>
);

export const IconBan = (p) => (
  <svg {...base} {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="m5.7 5.7 12.6 12.6" />
  </svg>
);

export const IconReceipt = (p) => (
  <svg {...base} strokeWidth={1.8} {...p}>
    <path d="M4 3l2 1.5L8 3l2 1.5L12 3l2 1.5L16 3l2 1.5L20 3v18l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5L8 21l-2-1.5L4 21z" />
    <path d="M14.5 9.6C14.1 8.7 13.2 8.3 12 8.3c-1.4 0-2.5.6-2.5 1.8 0 2.5 5 1.3 5 3.8 0 1.2-1.1 1.8-2.5 1.8-1.2 0-2.1-.4-2.5-1.3M12 7v10" />
  </svg>
);
