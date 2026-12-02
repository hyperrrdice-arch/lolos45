import Link from "next/link";

const paths = {
  home: "m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z",
  book: "M12 7v14M3 4h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5v15h-6a3 3 0 0 0-3 2 3 3 0 0 0-3-2H3Z",
  pencil: "m15 5 4 4M4 20l4.5-1 11-11a2.8 2.8 0 0 0-4-4l-11 11Z",
  timer: "M10 2h4M12 14l3-3M19 5l2 2M20 14a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z",
  rotate: "M3 11a9 9 0 1 1 2 7M3 4v7h7",
  chart: "M4 19h16M7 15v-4m5 4V5m5 10V8",
  settings: "M4 6h16M4 12h16M4 18h16M8 4v4m8 2v4m-7 2v4",
  menu: "M4 6h16M4 12h16M4 18h16",
  logout: "M10 3H4v18h6m6-5 4-4-4-4m4 4H9",
  message: "M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H8l-5 3v-3a2 2 0 0 1-1-2V6a2 2 0 0 1 2-2Zm3 5h10M7 13h6",
  shield: "M12 3l8 4v5c0 5-4 8-8 10-4-2-8-5-8-10V7Zm-3 9 2 2 4-4",
  chevron: "m9 6 6 6-6 6",
  arrow: "M4 12h15m-6-6 6 6-6 6",
  calendar: "M7 3v4m10-4v4M3 10h18M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z",
  clock: "M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
  check: "m5 12 4 4L19 6",
  target: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm-4 0h.01",
  grid: "M4 4h6v6H4Zm10 0h6v6h-6ZM4 14h6v6H4Zm10 0h6v6h-6Z",
  lock: "M7 10V7a5 5 0 0 1 10 0v3M5 10h14v11H5Zm7 5v2",
  flag: "M5 21V4m0 1c5-4 9 4 14 0v10c-5 4-9-4-14 0",
  checkCircle: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-13 0 3 3 5-6",
  compass: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-5-4-2 6-6 2 2-6Z",
} as const;

export type IconName = keyof typeof paths;

export function Icon({ name, className }: { name: IconName; className?: string }) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}

export function Brand({ inverse = false }: { inverse?: boolean }) {
  return (
    <Link className={inverse ? "brand brand-inverse" : "brand"} href="/">
      <span className="brand-mark"><Icon name="compass" /></span>
      <span>Lolos<span className="brand-number">45</span></span>
    </Link>
  );
}
