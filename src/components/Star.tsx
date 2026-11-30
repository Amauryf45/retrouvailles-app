// Étoile à quatre branches : le motif de tout le site (menu, étapes, ligne du temps).
export function Star({ className = "", filled = true, size }: { className?: string; filled?: boolean; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden>
      <path
        d="M12 0c.9 6.4 2.6 8.6 12 12-9.4 3.4-11.1 5.6-12 12-.9-6.4-2.6-8.6-12-12 9.4-3.4 11.1-5.6 12-12Z"
        fill={filled ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth={filled ? 0 : 1.4}
        strokeLinejoin="round"
      />
    </svg>
  );
}
