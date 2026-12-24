const paths = {
  dashboard: <path d="M4 4h7v9H4zM15 4h5v5h-5zM15 13h5v7h-5zM4 17h7v3H4z" />,
  plan: <><circle cx="6" cy="18" r="2.5" /><circle cx="18" cy="6" r="2.5" /><path d="M8.5 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.5" /></>,
  routes: <path d="M9 4L3 6.500v13.500l6-2.500 6 2.500 6-2.500V4l-6 2.500zM9 4v13.500M15 6.500V20" />,
  deliveries: <path d="M12 3l8 4.500v9L12 21l-8-4.500v-9zM4 7.500l8 4.500 8-4.500M12 12v9" />,
  drivers: <><circle cx="12" cy="8" r="4" /><path d="M4.500 20.500c.7-4 3.500-6 7.500-6s6.800 2 7.500 6" /></>,
  vehicles: <><path d="M3 6h11v10H3zM14 10h4l3 3v3h-7z" /><circle cx="7.500" cy="17.500" r="2" /><circle cx="17" cy="17.500" r="2" /></>,
  users: <><circle cx="9" cy="8" r="3.500" /><path d="M2.500 20c.5-4 3-6 6.500-6s6 2 6.500 6M16 5a3.500 3.500 0 0 1 0 6.500M18 14.500c2 .8 3.200 2.600 3.500 5.500" /></>,
  account: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="10" r="3" /><path d="M6.500 19c1-2.700 3-4 5.500-4s4.500 1.300 5.500 4" /></>,
  logout: <path d="M10 4H5v16h5M14 8l4 4-4 4M18 12H9" />,
  more: <path d="M5 7h14M5 12h14M5 17h14" />,
  place: <><path d="M12 21c4.500-4.700 7-8 7-11a7 7 0 0 0-14 0c0 3 2.500 6.300 7 11z" /><circle cx="12" cy="10" r="2.500" /></>,
  add: <path d="M12 5v14M5 12h14" />,
  up: <path d="M6 15l6-6 6 6" />,
  down: <path d="M6 9l6 6 6-6" />,
  depot: <path d="M3 21V9l9-5 9 5v12M8 21v-8h8v8" />,
  late: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3.500 2" /></>,
  failed: <><circle cx="12" cy="12" r="9" /><path d="M9 9l6 6M15 9l-6 6" /></>,
  urgent: <path d="M6 21V4h11l-2.500 4L17 12H6" />,
  alert: <path d="M12 4l9 16H3zM12 10v4M12 17v.01" />,
  waiting: <path d="M3 13l3-8h12l3 8v6H3zM3 13h5l1.500 3h5l1.500-3h5" />,
  next: <path d="M9 5l7 7-7 7" />,
  previous: <path d="M15 5l-7 7 7 7" />,
  navigate: <path d="M20 4L4 11l7 2 2 7z" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  done: <><circle cx="12" cy="12" r="9" /><path d="M8 12.500l2.700 2.700L16 9.500" /></>,
};

export type IconName = keyof typeof paths;

/** Sempre decorativo: o texto ou o aria-label do elemento em volta diz o que ele significa. */
export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
         strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[name]}
    </svg>
  );
}

export function Logo() {
  return (
    <span className="logo">
      <svg width="38" height="22" viewBox="0 0 44 26" fill="none" aria-hidden="true">
        <path d="M6 20h11c5 0 5-14 10-14h11" stroke="#FF6A13" strokeWidth="3.500" strokeLinecap="round" />
        <circle cx="6" cy="20" r="4" fill="none" stroke="currentColor" strokeWidth="3" />
        <circle cx="38" cy="6" r="4" fill="currentColor" stroke="currentColor" strokeWidth="3" />
      </svg>
      RouteOps
    </span>
  );
}
