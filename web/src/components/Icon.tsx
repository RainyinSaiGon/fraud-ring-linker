const paths = {
  all: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  clusters: "M12 8v5m-6 3v-3h12v3 M9 3h6v5H9z M3 16h6v5H3z M15 16h6v5h-6z",
  takeovers: "M12 2 4 5v6q0 7 8 11 8-4 8-11V5z M12 7v5m0 3v.5",
  mules: "M3 8h18l-5-5 M21 16H3l5 5",
  proposals: "M6 21v-5c0-5 12-3 12-9V3m-4 4 4-4 4 4 M6 3v4q0 2 2 3m8 4q2 1 2 3v4M2 7l4-4 4 4",
  refresh: "M20 10A8.2 8.2 0 0 0 5 7l-2 3m0-6v6h6 M4 14a8.2 8.2 0 0 0 15 3l2-3m0 6v-6h-6",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0 M15 15l6 6",
  next: "m9 5 7 7-7 7",
  previous: "m15 5-7 7 7 7",
};

export function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
         strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  );
}
