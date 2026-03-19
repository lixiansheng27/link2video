import { type ReactNode } from "react";

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <>
      {/* animated grid background */}
      <div className="fixed inset-0 z-0 overflow-hidden pointer-events-none">
        <div
          className="absolute -inset-1/2 animate-grid-drift"
          style={{
            backgroundImage:
              "linear-gradient(rgba(56,189,248,0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(56,189,248,0.03) 1px, transparent 1px)",
            backgroundSize: "60px 60px",
          }}
        />
        <div
          className="absolute -top-1/2 -left-1/2 w-[200%] h-[200%] animate-aurora"
          style={{
            background:
              "radial-gradient(ellipse 600px 400px at 50% 0%, rgba(56,189,248,0.06), transparent 70%), radial-gradient(ellipse 400px 300px at 80% 50%, rgba(139,92,246,0.04), transparent 60%)",
          }}
        />
      </div>

      {/* content */}
      <div className="relative z-10 flex flex-col items-center min-h-screen px-4 py-10 sm:py-12">
        <div className="w-full max-w-[880px]">{children}</div>
      </div>
    </>
  );
}
