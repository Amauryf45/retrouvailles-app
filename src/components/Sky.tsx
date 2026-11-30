"use client";
// Le ciel derrière tout le site : étoiles qui scintillent et dérivent, aurore, étoile filante,
// saut en vitesse lumière au changement de page, gerbes d'étoiles au clic, halo qui suit la souris.
import { useEffect, useRef } from "react";
import { reducedMotion } from "@/lib/fx";

type Star = { x: number; y: number; r: number; depth: number; phase: number; speed: number; hue: number };

function Starfield() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d")!;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    let stars: Star[] = [];
    let w = 0;
    let h = 0;
    let shooting: { x: number; y: number; vx: number; vy: number; life: number } | null = null;
    let nextShot = performance.now() + 3500;
    let warpStart = -1e9;
    const WARP_MS = 800;

    function resize() {
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.min(340, Math.round((w * h) / 3800));
      stars = Array.from({ length: n }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        r: Math.random() ** 3 * 1.7 + 0.35,
        depth: Math.random() * 0.8 + 0.2,
        phase: Math.random() * Math.PI * 2,
        speed: Math.random() * 1.5 + 0.5,
        hue: Math.random() < 0.14 ? 45 : Math.random() < 0.32 ? 258 : 222,
      }));
    }

    function draw(t: number) {
      ctx.clearRect(0, 0, w, h);
      const scroll = window.scrollY;
      const p = Math.min(1, (t - warpStart) / WARP_MS);
      const wv = p < 1 ? Math.sin(Math.PI * p) : 0; // monte puis redescend
      const cx = w / 2;
      const cy = h / 2;
      for (const s of stars) {
        let x = s.x;
        let y = (((s.y - scroll * s.depth * 0.15 + t * 0.004 * s.depth) % h) + h) % h;
        const twinkle = 0.55 + 0.45 * Math.sin(t * 0.001 * s.speed + s.phase);
        ctx.fillStyle = `hsl(${s.hue} 100% ${s.hue === 45 ? 75 : 88}%)`;
        if (wv > 0.01) {
          const push = 1 + wv * 0.55 * s.depth;
          const nx = cx + (x - cx) * push;
          const ny = cy + (y - cy) * push;
          const tail = wv * 0.5 * s.depth;
          ctx.globalAlpha = Math.min(1, 0.4 + wv) * (0.4 + s.depth * 0.6);
          ctx.strokeStyle = ctx.fillStyle;
          ctx.lineWidth = s.r * (0.8 + s.depth);
          ctx.beginPath();
          ctx.moveTo(nx, ny);
          ctx.lineTo(nx - (nx - cx) * tail, ny - (ny - cy) * tail);
          ctx.stroke();
          continue;
        }
        ctx.globalAlpha = twinkle * (0.35 + s.depth * 0.65);
        ctx.beginPath();
        ctx.arc(x, y, s.r * (0.6 + s.depth * 0.6), 0, Math.PI * 2);
        ctx.fill();
        if (s.r > 1.2) {
          ctx.globalAlpha *= 0.25;
          ctx.beginPath();
          ctx.arc(x, y, s.r * 3.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (!shooting && t > nextShot) {
        shooting = { x: Math.random() * w * 0.7, y: Math.random() * h * 0.35, vx: 9, vy: 3.6, life: 1 };
        nextShot = t + 6000 + Math.random() * 8000;
      }
      if (shooting) {
        const s = shooting;
        const grad = ctx.createLinearGradient(s.x, s.y, s.x - s.vx * 14, s.y - s.vy * 14);
        grad.addColorStop(0, "rgba(255,255,255,0.95)");
        grad.addColorStop(1, "rgba(160,140,255,0)");
        ctx.globalAlpha = s.life;
        ctx.strokeStyle = grad;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(s.x - s.vx * 14, s.y - s.vy * 14);
        ctx.stroke();
        s.x += s.vx;
        s.y += s.vy;
        s.life -= 0.012;
        if (s.life <= 0 || s.x > w + 100) shooting = null;
      }
      ctx.globalAlpha = 1;
    }

    resize();
    let raf = 0;
    let last = 0;
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      const warping = t - warpStart < WARP_MS;
      if (!warping && t - last < 33) return; // 30 images/s au repos, pleine vitesse pendant le saut
      last = t;
      draw(t);
    };
    if (reducedMotion()) draw(0);
    else raf = requestAnimationFrame(loop);
    const onResize = () => {
      resize();
      if (reducedMotion()) draw(0);
    };
    const onWarp = () => {
      warpStart = performance.now();
    };
    window.addEventListener("resize", onResize);
    window.addEventListener("rv-warp", onWarp);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("rv-warp", onWarp);
    };
  }, []);
  return <canvas ref={ref} className="sky-stars" aria-hidden />;
}

function Bursts() {
  useEffect(() => {
    const onCelebrate = (ev: Event) => {
      if (reducedMotion()) return;
      const { x, y, kind } = (ev as CustomEvent).detail as { x: number; y: number; kind: string };
      const colors = kind === "maybe" ? ["#ffd66e", "#ffffff"] : kind === "friend" ? ["#b9a8ff", "#ffffff", "#ff8fc7"] : ["#7cf5d0", "#ffe08a", "#ffffff", "#b9a8ff"];
      const count = kind === "maybe" ? 14 : 32;
      // Onde de choc : un anneau de lumière qui s'élargit.
      const ring = document.createElement("span");
      ring.className = "shock";
      ring.style.left = `${x}px`;
      ring.style.top = `${y}px`;
      ring.style.color = colors[0];
      document.body.appendChild(ring);
      ring.animate(
        [
          { transform: "translate(-50%,-50%) scale(0.1)", opacity: 1 },
          { transform: "translate(-50%,-50%) scale(1)", opacity: 0 },
        ],
        { duration: 700, easing: "cubic-bezier(.15,.8,.3,1)" },
      ).onfinish = () => ring.remove();
      for (let i = 0; i < count; i++) {
        const p = document.createElement("span");
        p.className = "spark";
        p.style.left = `${x}px`;
        p.style.top = `${y}px`;
        p.style.color = colors[i % colors.length];
        const size = 7 + Math.random() * 11;
        p.style.width = p.style.height = `${size}px`;
        document.body.appendChild(p);
        const angle = Math.random() * Math.PI * 2;
        const dist = 50 + Math.random() * (kind === "maybe" ? 70 : 150);
        const dx = Math.cos(angle) * dist;
        const dy = Math.sin(angle) * dist;
        p.animate(
          [
            { transform: "translate(-50%,-50%) scale(0.2) rotate(0deg)", opacity: 1 },
            { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(1) rotate(180deg)`, opacity: 1, offset: 0.65 },
            { transform: `translate(calc(-50% + ${dx * 1.15}px), calc(-50% + ${dy * 1.15}px)) scale(0) rotate(260deg)`, opacity: 0 },
          ],
          { duration: 800 + Math.random() * 400, easing: "cubic-bezier(.15,.8,.3,1)" },
        ).onfinish = () => p.remove();
      }
    };
    window.addEventListener("rv-celebrate", onCelebrate);
    return () => window.removeEventListener("rv-celebrate", onCelebrate);
  }, []);
  return null;
}

// Halo doux qui suit la souris, seulement avec une souris (pas au doigt).
function Glow() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!window.matchMedia("(pointer: fine)").matches || reducedMotion()) return;
    const el = ref.current!;
    el.style.opacity = "1";
    const move = (e: PointerEvent) => {
      el.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
    };
    window.addEventListener("pointermove", move);
    return () => window.removeEventListener("pointermove", move);
  }, []);
  return <div ref={ref} className="sky-glow" aria-hidden />;
}

export function Sky() {
  return (
    <>
      <div className="sky-aurora" aria-hidden />
      <Starfield />
      <Glow />
      <Bursts />
    </>
  );
}
