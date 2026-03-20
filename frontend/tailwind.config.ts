/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        deep: "#06080f",
        mid: "#0c1018",
        card: "rgba(12, 18, 30, 0.72)",
        dim: "#525f7f",
        cyan: "#22d3ee",
        neon: "#38bdf8",
        accent: "#a78bfa",
        aurora: {
          cyan: "#22d3ee",
          blue: "#3b82f6",
          indigo: "#6366f1",
          violet: "#8b5cf6",
          fuchsia: "#d946ef",
        },
        surface: {
          DEFAULT: "rgba(12, 18, 30, 0.72)",
          elevated: "rgba(15, 23, 42, 0.85)",
          hover: "rgba(20, 30, 55, 0.9)",
        },
        glow: {
          cyan: "rgba(34, 211, 238, 0.15)",
          blue: "rgba(59, 130, 246, 0.12)",
          violet: "rgba(139, 92, 246, 0.10)",
          fuchsia: "rgba(217, 70, 239, 0.08)",
        },
      },
      fontFamily: {
        sans: ['"Noto Sans SC"', "system-ui", "sans-serif"],
        mono: ['"JetBrains Mono"', "monospace"],
      },
      animation: {
        "grid-drift": "grid-drift 25s linear infinite",
        aurora: "aurora 12s ease-in-out infinite alternate",
        "aurora-slow": "aurora-slow 20s ease-in-out infinite alternate",
        "pulse-dot": "pulse-dot 2s ease-in-out infinite",
        scan: "scan 5s ease-in-out infinite",
        "progress-ind": "progress-ind 1.4s ease-in-out infinite",
        shimmer: "shimmer 2.5s ease-in-out infinite",
        "fade-in-up": "fade-in-up 0.6s ease-out both",
        "slide-up": "slide-up 0.5s ease-out both",
        float: "float 6s ease-in-out infinite",
        "glow-pulse": "glow-pulse 3s ease-in-out infinite",
        "border-flow": "border-flow 4s linear infinite",
        "spin-slow": "spin 8s linear infinite",
      },
      keyframes: {
        "grid-drift": {
          "0%": { transform: "translate(0, 0)" },
          "100%": { transform: "translate(60px, 60px)" },
        },
        aurora: {
          "0%": { opacity: "0.5", transform: "scale(1) translateY(0) rotate(0deg)" },
          "50%": { opacity: "0.8", transform: "scale(1.05) translateY(-15px) rotate(1deg)" },
          "100%": { opacity: "1", transform: "scale(1.1) translateY(-30px) rotate(-1deg)" },
        },
        "aurora-slow": {
          "0%": { transform: "translate(0, 0) scale(1)", opacity: "0.4" },
          "33%": { transform: "translate(30px, -20px) scale(1.1)", opacity: "0.6" },
          "66%": { transform: "translate(-20px, 10px) scale(0.95)", opacity: "0.5" },
          "100%": { transform: "translate(10px, -30px) scale(1.05)", opacity: "0.7" },
        },
        "pulse-dot": {
          "0%, 100%": { opacity: "1", transform: "scale(1)" },
          "50%": { opacity: "0.4", transform: "scale(0.8)" },
        },
        scan: {
          "0%, 100%": { top: "0", opacity: "0" },
          "10%": { opacity: "0.8" },
          "50%": { top: "100%" },
          "90%": { opacity: "0.8" },
        },
        "progress-ind": {
          "0%": { transform: "translateX(-120%)" },
          "100%": { transform: "translateX(320%)" },
        },
        shimmer: {
          "0%": { backgroundPosition: "-200% 0" },
          "100%": { backgroundPosition: "200% 0" },
        },
        "fade-in-up": {
          "0%": { opacity: "0", transform: "translateY(16px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        "slide-up": {
          "0%": { opacity: "0", transform: "translateY(24px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        float: {
          "0%, 100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-8px)" },
        },
        "glow-pulse": {
          "0%, 100%": { boxShadow: "0 0 20px rgba(34, 211, 238, 0.15), 0 0 40px rgba(59, 130, 246, 0.08)" },
          "50%": { boxShadow: "0 0 30px rgba(34, 211, 238, 0.25), 0 0 60px rgba(59, 130, 246, 0.15)" },
        },
        "border-flow": {
          "0%": { backgroundPosition: "0% 50%" },
          "50%": { backgroundPosition: "100% 50%" },
          "100%": { backgroundPosition: "0% 50%" },
        },
      },
      backgroundImage: {
        "aurora-gradient": "linear-gradient(135deg, #22d3ee, #3b82f6, #6366f1, #8b5cf6, #d946ef)",
        "aurora-gradient-text": "linear-gradient(135deg, #22d3ee, #6366f1, #d946ef, #22d3ee)",
      },
    },
  },
  plugins: [],
};
