import type { Guest, Tag } from "@/lib/types";

// Le rond d'une personne : photo (ou initiales) entourée d'un anneau découpé
// en autant de segments de couleur que la personne a de groupes.
export function ringSegments(colors: string[], r: number) {
  const c = 2 * Math.PI * r;
  const n = colors.length;
  const gap = n > 1 ? c * 0.02 : 0;
  const len = c / n - gap;
  return colors.map((color, i) => ({
    color,
    dasharray: `${len} ${c - len}`,
    dashoffset: -(i * (c / n)) + c / 4,
  }));
}

export function Avatar({
  guest,
  tags,
  size = 44,
  className = "",
}: {
  guest: Guest;
  tags: Tag[];
  size?: number;
  className?: string;
}) {
  const colors = guest.tagIds.map((id) => tags.find((t) => t.id === id)?.color).filter(Boolean) as string[];
  const ring = colors.length ? colors : ["var(--color-line)"];
  const r = 46;
  const initials = (guest.firstName[0] ?? "") + (guest.lastName[0] ?? "");
  const clip = `clip-${guest.id}-${size}`;
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className={`shrink-0 ${className}`} role="img" aria-label={guest.firstName}>
      <defs>
        <clipPath id={clip}>
          <circle cx="50" cy="50" r="38" />
        </clipPath>
      </defs>
      {guest.photoV > 0 ? (
        <image href={`/api/photo/${guest.id}?v=${guest.photoV}`} x="12" y="12" width="76" height="76" clipPath={`url(#${clip})`} preserveAspectRatio="xMidYMid slice" />
      ) : (
        <>
          <circle cx="50" cy="50" r="38" style={{ fill: "var(--color-avatar-bg)", opacity: guest.joined ? 1 : 0.55 }} />
          <text x="50" y="51" textAnchor="middle" dominantBaseline="central" fontSize="30" fontWeight="700" style={{ fill: "var(--color-avatar-ink)", opacity: guest.joined ? 1 : 0.6 }}>
            {initials.toUpperCase()}
          </text>
        </>
      )}
      {ringSegments(ring, r).map((s, i) => (
        <circle key={i} cx="50" cy="50" r={r} fill="none" style={{ stroke: s.color }} strokeWidth="7" strokeDasharray={s.dasharray} strokeDashoffset={s.dashoffset} />
      ))}
    </svg>
  );
}

export function TagDot({ tag, active = true, onClick }: { tag: Tag; active?: boolean; onClick?: () => void }) {
  const style = active
    ? { background: tag.color, borderColor: tag.color, color: "#fff" }
    : { background: "var(--color-card)", borderColor: "var(--color-line)", color: "var(--color-soft)" };
  const inner = (
    <>
      {!active && <span className="h-2.5 w-2.5 rounded-full" style={{ background: tag.color }} />}
      {tag.name}
    </>
  );
  return onClick ? (
    <button type="button" onClick={onClick} aria-pressed={active} className="chip" style={style}>
      {inner}
    </button>
  ) : (
    <span className="chip" style={style}>
      {inner}
    </span>
  );
}
