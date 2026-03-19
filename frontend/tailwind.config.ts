/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        deep: "#0a0e17",
        mid: "#0f1520",
        card: "rgba(15, 23, 42, 0.75)",
        dim: "#64748b",
        cyan: "#22d3ee",
        neon: "#38bdf8",
        accent: "#a78bfa",
      },
      fontFamily: {
        sans: ['"Noto Sans SC"', "system-ui", "sans-serif"],
        mono: ['"JetBrains Mono"', "monospace"],
      },
      animation: {
        "grid-drift": "grid-drift 20s linear infinite",
        aurora: "aurora 15s ease-in-out infinite alternate",
        "pulse-dot": "pulse-dot 2s ease-in-out infinite",
        scan: "scan 4s ease-in-out infinite",
        "progress-ind": "progress-ind 1.4s ease-in-out infinite",
      },
      keyframes: {
        "grid-drift": {
          "0%": { transform: "translate(0,0)" },
          "100%": { transform: "translate(60px,60px)" },
        },
        aurora: {
          "0%": { opacity: "0.6", transform: "scale(1) translateY(0)" },
          "100%": { opacity: "1", transform: "scale(1.1) translateY(-30px)" },
        },
        "pulse-dot": {
          "0%,100%": { opacity: "1" },
          "50%": { opacity: "0.4" },
        },
        scan: {
          "0%,100%": { top: "0", opacity: "0" },
          "10%": { opacity: "1" },
          "50%": { top: "100%" },
          "90%": { opacity: "1" },
        },
        "progress-ind": {
          "0%": { transform: "translateX(-120%)" },
          "100%": { transform: "translateX(320%)" },
        },
      },
    },
  },
  plugins: [],
};
