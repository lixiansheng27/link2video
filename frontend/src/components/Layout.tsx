import { type ReactNode, useEffect, useRef } from "react";

export default function Layout({ children }: { children: ReactNode }) {
  const containerRef = useRef<HTMLDivElement>(null);

  /* 鼠标跟随高光 — 给所有 .glass-card 设置 CSS 变量 */
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      const cards = containerRef.current?.querySelectorAll(".glass-card");
      cards?.forEach((card) => {
        const rect = (card as HTMLElement).getBoundingClientRect();
        (card as HTMLElement).style.setProperty("--mouse-x", `${e.clientX - rect.left}px`);
        (card as HTMLElement).style.setProperty("--mouse-y", `${e.clientY - rect.top}px`);
      });
    };
    window.addEventListener("mousemove", handler);
    return () => window.removeEventListener("mousemove", handler);
  }, []);

  return (
    <>
      {/* ── multi-layer aurora background ── */}
      <div className="fixed inset-0 z-0 overflow-hidden pointer-events-none bg-deep">
        {/* grid pattern */}
        <div
          className="absolute -inset-1/2 animate-grid-drift opacity-40"
          style={{
            backgroundImage:
              "linear-gradient(rgba(56,189,248,0.025) 1px, transparent 1px), linear-gradient(90deg, rgba(56,189,248,0.025) 1px, transparent 1px)",
            backgroundSize: "56px 56px",
          }}
        />

        {/* aurora orb — top center (cyan) */}
        <div
          className="absolute -top-[30%] left-1/2 -translate-x-1/2 w-[800px] h-[600px] animate-aurora opacity-60"
          style={{
            background:
              "radial-gradient(ellipse at center, rgba(34,211,238,0.08), rgba(59,130,246,0.04) 40%, transparent 70%)",
          }}
        />

        {/* aurora orb — right (violet) */}
        <div
          className="absolute top-1/4 -right-[10%] w-[500px] h-[500px] animate-aurora-slow opacity-40"
          style={{
            background:
              "radial-gradient(ellipse at center, rgba(139,92,246,0.06), rgba(217,70,239,0.03) 50%, transparent 70%)",
          }}
        />

        {/* aurora orb — bottom-left (blue) */}
        <div
          className="absolute -bottom-[20%] -left-[10%] w-[600px] h-[400px] animate-aurora opacity-30"
          style={{
            background:
              "radial-gradient(ellipse at center, rgba(59,130,246,0.06), rgba(34,211,238,0.02) 50%, transparent 70%)",
            animationDelay: "5s",
            animationDirection: "alternate-reverse",
          }}
        />

        {/* subtle noise texture */}
        <div
          className="absolute inset-0 opacity-[0.015]"
          style={{
            backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")`,
          }}
        />

        {/* vignette */}
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse at 50% 50%, transparent 40%, rgba(6,8,15,0.5) 100%)",
          }}
        />
      </div>

      {/* ── content ── */}
      <div
        ref={containerRef}
        className="relative z-10 flex flex-col items-center min-h-screen px-4 py-10 sm:py-14"
      >
        <div className="w-full max-w-[880px] stagger-children">{children}</div>
      </div>
    </>
  );
}
