const P = {
  today: "M12 3v2M12 19v2M4.6 4.6 6 6M18 18l1.4 1.4M3 12h2M19 12h2M4.6 19.4 6 18M18 6l1.4-1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8",
  diary: "M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1M4 10h16M8 3v4M16 3v4",
  people: "M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8M4.5 20c.8-3.6 3.8-5.5 7.500-5.500s6.700 1.900 7.500 5.500",
  money: "M7 5h10M7 9h10M7 5h3.500a4 4 0 0 1 0 8H7l7 7",
  stock: "M9 3h6M10 3v6l-4.500 8.500A2.400 2.400 0 0 0 7.600 21h8.800a2.400 2.400 0 0 0 2.100-3.500L14 9V3M7.800 15h8.400",
  search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14M16.200 16.200 21 21",
  close: "M6 6l12 12M18 6 6 18",
  check: "M5 12.500 10 17.500 19.500 7",
  plus: "M12 5v14M5 12h14",
  back: "M14.500 5 7.500 12l7 7",
  next: "M9.500 5l7 7-7 7",
  undo: "M9 7 4.500 11.500 9 16M5 11.500h9a5 5 0 0 1 0 10h-2",
  alert: "M12 4 2.800 20h18.400L12 4M12 10v4.500M12 17.300v.2",
  lock: "M6.500 11h11v9h-11zM9 11V8a3 3 0 0 1 6 0v3",
  info: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 11v5M12 7.800v.2",
} as const;
export type IconName = keyof typeof P;
export function Icon({ n, size = 22 }: { n: IconName; size?: number }) {
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={P[n]} />
    </svg>
  );
}
