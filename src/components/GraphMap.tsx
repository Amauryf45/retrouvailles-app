"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY, type SimulationNodeDatum } from "d3-force";
import { Avatar, TagDot } from "./Avatar";
import { LinkControl } from "./LinkControl";
import { fullName, linkMap } from "@/lib/client";
import type { AppState, Level } from "@/lib/types";

type Node = SimulationNodeDatum & { id: string; tx: number; ty: number };
type View = { x: number; y: number; k: number };
const NODE = 46; // diamètre d'un rond, en unités de la carte

// Générateur pseudo-aléatoire fixe : la carte a la même forme à chaque visite.
function lcg(seed: number) {
  let s = seed;
  return () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296;
}

// Positions calculées une fois. Chaque groupe a un point d'ancrage sur un cercle ; une personne
// est attirée vers la moyenne de ses groupes, donc celles qui en ont plusieurs se placent entre deux.
function computeLayout(state: AppState) {
  const used = state.tags.filter((t) => state.guests.some((g) => g.tagIds.includes(t.id)));
  const radius = Math.max(220, 44 * Math.sqrt(state.guests.length));
  const anchors = new Map<string, { x: number; y: number }>();
  used.forEach((t, i) => {
    const angle = (i / used.length) * 2 * Math.PI - Math.PI / 2;
    anchors.set(t.id, { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius });
  });
  const rand = lcg(7);
  const nodes: Node[] = state.guests.map((g) => {
    const pts = g.tagIds.map((t) => anchors.get(t)).filter(Boolean) as { x: number; y: number }[];
    const tx = pts.length ? pts.reduce((s, p) => s + p.x, 0) / pts.length : 0;
    const ty = pts.length ? pts.reduce((s, p) => s + p.y, 0) / pts.length : 0;
    return { id: g.id, tx, ty, x: tx + (rand() - 0.5) * 80, y: ty + (rand() - 0.5) * 80 };
  });
  const ids = new Set(nodes.map((n) => n.id));
  const links = state.connections
    .filter((c) => ids.has(c.a) && ids.has(c.b))
    .map((c) => ({ source: c.a, target: c.b, level: c.level }));
  const sim = forceSimulation(nodes)
    .randomSource(rand)
    .force("x", forceX<Node>((n) => n.tx).strength(0.3))
    .force("y", forceY<Node>((n) => n.ty).strength(0.3))
    .force("charge", forceManyBody().strength(-70))
    .force("collide", forceCollide(NODE / 2 + 9))
    .force(
      "link",
      forceLink<Node, { source: string | Node; target: string | Node; level: Level }>(links)
        .id((n) => n.id)
        .distance((l) => (l.level === "friend" ? 75 : 130))
        .strength((l) => (l.level === "friend" ? 0.06 : 0.01)),
    )
    .stop();
  sim.tick(320);
  const pos = new Map(nodes.map((n) => [n.id, { x: n.x!, y: n.y! }]));
  const labels = used.map((t) => {
    const a = anchors.get(t.id)!;
    const members = nodes.filter((n) => state.guests.find((g) => g.id === n.id)!.tagIds.includes(t.id));
    const far = Math.max(...members.map((n) => Math.hypot(n.x!, n.y!)), radius);
    const len = Math.hypot(a.x, a.y) || 1;
    return { tag: t, x: (a.x / len) * (far + 70), y: (a.y / len) * (far + 70) };
  });
  const xs = [...pos.values()].map((p) => p.x).concat(labels.map((l) => l.x));
  const ys = [...pos.values()].map((p) => p.y).concat(labels.map((l) => l.y));
  const box = xs.length
    ? { x0: Math.min(...xs) - 90, x1: Math.max(...xs) + 90, y0: Math.min(...ys) - 60, y1: Math.max(...ys) + 70 }
    : { x0: -200, x1: 200, y0: -200, y1: 200 };
  return { pos, labels, box };
}

export function GraphMap({ state, mutate, header }: { state: AppState; mutate: () => void; header: React.ReactNode }) {
  // La forme ne dépend que de qui est là, des groupes et des liens : on la recalcule seulement si ça change.
  const layoutKey = useMemo(
    () =>
      JSON.stringify([
        state.guests.map((g) => [g.id, g.tagIds]),
        state.connections.map((c) => [c.a, c.b, c.level]),
      ]),
    [state.guests, state.connections],
  );
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const layout = useMemo(() => computeLayout(state), [layoutKey]);

  const wrapRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [view, setView] = useState<View | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [off, setOff] = useState<Set<string>>(new Set()); // groupes masqués
  const [showFriend, setShowFriend] = useState(true);
  const [showAcq, setShowAcq] = useState(true);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const moved = useRef(0);

  useEffect(() => {
    const el = wrapRef.current!;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Zone libre de la carte : sous le titre et les filtres, au-dessus de l'étoile du menu, entre les bords.
  function frame() {
    const top = Math.max(0, (headerRef.current?.offsetHeight ?? 0) - 24);
    const bottom = 110;
    const side = size.w < 640 ? 12 : 72;
    return { top, w: size.w - side * 2, h: Math.max(120, size.h - top - bottom) };
  }
  function fit(): View {
    const { box } = layout;
    const f = frame();
    const k = Math.min(f.w / (box.x1 - box.x0), f.h / (box.y1 - box.y0), 1.6);
    return { k, x: size.w / 2 - ((box.x0 + box.x1) / 2) * k, y: f.top + f.h / 2 - ((box.y0 + box.y1) / 2) * k };
  }
  useEffect(() => {
    if (!size.w || !size.h || view) return;
    // Sur téléphone la vue d'ensemble est illisible : on ouvre centré sur soi, assez près pour lire les prénoms.
    const whole = fit();
    const mine = layout.pos.get(state.me!.id);
    const f = frame();
    if (size.w < 640 && mine && whole.k < 0.7) setView({ k: 0.7, x: size.w / 2 - mine.x * 0.7, y: f.top + f.h / 2 - mine.y * 0.7 });
    else setView(whole);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size, view]);

  function zoomAt(cx: number, cy: number, factor: number) {
    setView((v) => {
      if (!v) return v;
      const k = Math.min(4, Math.max(0.15, v.k * factor));
      const f = k / v.k;
      return { k, x: cx - (cx - v.x) * f, y: cy - (cy - v.y) * f };
    });
  }
  const local = (e: { clientX: number; clientY: number }) => {
    const r = wrapRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  function onPointerDown(e: React.PointerEvent) {
    pointers.current.set(e.pointerId, local(e));
    if (pointers.current.size === 1) moved.current = 0;
  }
  function onPointerMove(e: React.PointerEvent) {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    const cur = local(e);
    if (pointers.current.size === 1) {
      const dx = cur.x - prev.x;
      const dy = cur.y - prev.y;
      moved.current += Math.abs(dx) + Math.abs(dy);
      if (moved.current > 6) {
        (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
        setView((v) => v && { ...v, x: v.x + dx, y: v.y + dy });
      }
    } else if (pointers.current.size === 2) {
      const other = [...pointers.current.entries()].find(([id]) => id !== e.pointerId)![1];
      const before = Math.hypot(prev.x - other.x, prev.y - other.y);
      const after = Math.hypot(cur.x - other.x, cur.y - other.y);
      moved.current += 10;
      if (before > 0) zoomAt((cur.x + other.x) / 2, (cur.y + other.y) / 2, after / before);
    }
    pointers.current.set(e.pointerId, cur);
  }
  function onPointerUp(e: React.PointerEvent) {
    pointers.current.delete(e.pointerId);
  }
  // La molette doit bloquer le défilement de la page : écouteur non passif obligatoire.
  useEffect(() => {
    const el = wrapRef.current!;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const p = local(e);
      zoomAt(p.x, p.y, Math.exp(-e.deltaY * 0.0015));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const visible = new Set(
    state.guests.filter((g) => (g.tagIds.length ? g.tagIds.some((t) => !off.has(t)) : off.size === 0)).map((g) => g.id),
  );
  const edges = state.connections.filter(
    (c) => visible.has(c.a) && visible.has(c.b) && (c.level === "friend" ? showFriend : showAcq),
  );
  const near = selected ? new Set([selected, ...edges.filter((c) => c.a === selected || c.b === selected).map((c) => (c.a === selected ? c.b : c.a))]) : null;
  // Plus il y a de traits, plus ils sont légers : la carte reste lisible avec 1000 liens.
  const calm = Math.min(0.42, Math.max(0.1, 170 / Math.max(1, edges.length)));
  const sel = selected ? state.guests.find((g) => g.id === selected) : null;
  const myLinks = linkMap(state, state.me!.id);
  const tap = (id: string | null) => {
    if (moved.current <= 6) setSelected(id);
  };
  const toggle = (active: boolean, label: string, onClick: () => void, sample: React.ReactNode) => (
    <button type="button" aria-pressed={active} onClick={onClick} className="chip shrink-0 backdrop-blur" style={active ? { background: "rgb(238 240 255 / 0.12)", borderColor: "rgb(238 240 255 / 0.6)", color: "#fff" } : { background: "rgb(5 7 26 / 0.5)", borderColor: "var(--color-line)", color: "var(--color-soft)" }}>
      {sample}
      {label}
    </button>
  );

  return (
    <div className="fixed inset-0">
      <div
        ref={wrapRef}
        className="absolute inset-0 cursor-grab touch-none select-none overflow-hidden active:cursor-grabbing"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onClick={() => tap(null)}
      >
        {view && (
          <svg width={size.w} height={size.h} role="img" aria-label="Carte des liens entre invités">
            <g transform={`translate(${view.x},${view.y}) scale(${view.k})`}>
              {layout.labels.map(({ tag, x, y }) =>
                off.has(tag.id) ? null : (
                  <text
                    key={tag.id}
                    x={x}
                    y={y}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize={26}
                    fontWeight={700}
                    fill={tag.color}
                    className="edge-fade"
                    strokeWidth={6}
                    paintOrder="stroke"
                    strokeLinejoin="round"
                    style={{ stroke: "var(--map-halo)", fontFamily: "var(--font-display)", letterSpacing: "-0.03em", filter: `drop-shadow(0 0 12px ${tag.color})` }}
                  >
                    {tag.name}
                  </text>
                ),
              )}
              {edges.map((c, i) => {
                const a = layout.pos.get(c.a);
                const b = layout.pos.get(c.b);
                if (!a || !b) return null;
                const hot = selected && (c.a === selected || c.b === selected);
                const friend = c.level === "friend";
                const color = hot ? "var(--map-hot)" : "var(--map-line)";
                const d = `M${a.x},${a.y}L${b.x},${b.y}`;
                const delay = { animationDelay: `${300 + Math.min(i * 2, 700)}ms` };
                return (
                  <g key={c.a + c.b} opacity={selected ? (hot ? 0.95 : 0.05) : calm}>
                    {friend && <path d={d} fill="none" style={{ stroke: color, ...delay }} strokeWidth={10} opacity={0.22} strokeLinecap="round" className="edge-fade" />}
                    <path
                      d={d}
                      fill="none"
                      pathLength={friend ? 1 : undefined}
                      className={friend ? "edge-draw" : "edge-fade"}
                      style={{ stroke: color, ...delay }}
                      strokeWidth={friend ? 3.2 : 1.3}
                      strokeDasharray={friend ? undefined : "2 5"}
                      strokeLinecap="round"
                    />
                  </g>
                );
              })}
              {state.guests.map((g, i) => {
                const p = layout.pos.get(g.id);
                if (!p || !visible.has(g.id)) return null;
                const dim = near && !near.has(g.id);
                const isMe = g.id === state.me!.id;
                return (
                  <g
                    key={g.id}
                    transform={`translate(${p.x - NODE / 2},${p.y - NODE / 2})`}
                    opacity={dim ? 0.18 : 1}
                    className="cursor-pointer"
                    onClick={(e) => {
                      e.stopPropagation();
                      tap(g.id);
                    }}
                  >
                    <g className="node-in" style={{ animationDelay: `${Math.min(i * 14, 700)}ms` }}>
                      {isMe && <circle cx={NODE / 2} cy={NODE / 2} r={NODE / 2 + 6} style={{ fill: "var(--color-me)" }} opacity={0.7} className="me-pulse" />}
                      <circle cx={NODE / 2} cy={NODE / 2} r={NODE / 2 - 1} fill="#0d1130" />
                      <Avatar guest={g} tags={state.tags} size={NODE} />
                      <text x={NODE / 2} y={NODE + 11} textAnchor="middle" fontSize="11" fontWeight="700" strokeWidth="3" paintOrder="stroke" style={{ fill: "var(--color-ink)", stroke: "var(--map-halo)" }}>
                        {isMe ? "Toi" : g.firstName}
                      </text>
                    </g>
                  </g>
                );
              })}
            </g>
          </svg>
        )}
      </div>

      {/* Calques par-dessus la carte : titre et filtres en haut, commandes à droite, fiche en bas. */}
      <div ref={headerRef} className="pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-paper via-paper/70 to-transparent px-5 pb-10 pt-16">
        <div className="pointer-events-auto mx-auto max-w-5xl">
          {header}
          <div className="-mx-5 mt-5 flex gap-2 overflow-x-auto px-5 pb-1">
            {toggle(showFriend, "Amis", () => setShowFriend(!showFriend), <svg width="22" height="8"><line x1="0" y1="4" x2="22" y2="4" stroke="currentColor" strokeWidth="3.5" /></svg>)}
            {toggle(showAcq, "Déjà vus", () => setShowAcq(!showAcq), <svg width="22" height="8"><line x1="0" y1="4" x2="22" y2="4" stroke="currentColor" strokeWidth="1.5" strokeDasharray="2 4" /></svg>)}
            {layout.labels.map(({ tag }) => (
              <span key={tag.id} className="shrink-0">
                <TagDot
                  tag={tag}
                  active={!off.has(tag.id)}
                  onClick={() => {
                    const next = new Set(off);
                    if (next.has(tag.id)) next.delete(tag.id);
                    else next.add(tag.id);
                    setOff(next);
                  }}
                />
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="absolute right-4 top-1/2 flex -translate-y-1/2 flex-col gap-2">
        <button type="button" className="btn-quiet h-11 w-11 !p-0 text-xl" aria-label="Zoomer" onClick={() => zoomAt(size.w / 2, size.h / 2, 1.35)}>
          +
        </button>
        <button type="button" className="btn-quiet h-11 w-11 !p-0 text-xl" aria-label="Dézoomer" onClick={() => zoomAt(size.w / 2, size.h / 2, 1 / 1.35)}>
          −
        </button>
        <button type="button" className="btn-quiet h-11 w-11 !p-0 text-[0.7rem]" aria-label="Tout voir" onClick={() => { setView(fit()); setSelected(null); }}>
          Tout
        </button>
        <button type="button" className="btn-quiet h-11 w-11 !p-0 text-[0.7rem]" aria-label="Me trouver" onClick={() => setSelected(state.me!.id)}>
          Moi
        </button>
      </div>

      {sel ? (
        <div className="page absolute inset-x-4 bottom-28 mx-auto max-w-xl border-t border-line bg-paper/80 p-4 backdrop-blur-xl" onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
          <div className="flex items-center gap-3">
            <Avatar guest={sel} tags={state.tags} size={56} className="avatar" />
            <div className="min-w-0 flex-1">
              <p className="display truncate text-lg font-bold">{sel.id === state.me!.id ? "C'est toi" : fullName(sel)}</p>
              <p className="text-sm text-soft">
                {(near?.size ?? 1) - 1} lien{(near?.size ?? 1) - 1 > 1 ? "s" : ""} affiché{(near?.size ?? 1) - 1 > 1 ? "s" : ""}
              </p>
            </div>
            <Link href={`/p/${sel.id}`} className="link shrink-0 text-sm">
              Voir la fiche
            </Link>
          </div>
          {sel.id !== state.me!.id && <LinkControl otherId={sel.id} level={myLinks.get(sel.id) ?? null} mutate={mutate} className="mt-4 w-full" />}
        </div>
      ) : (
        <p className="hint-out pointer-events-none absolute inset-x-0 bottom-28 px-6 text-center text-xs text-soft">
          Glisse pour te déplacer, pince pour zoomer, touche une étoile pour voir ses liens.
        </p>
      )}
    </div>
  );
}
