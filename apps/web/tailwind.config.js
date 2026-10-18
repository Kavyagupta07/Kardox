/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      opacity: {
        8: "0.08",
        12: "0.12",
        15: "0.15",
      },
      colors: {
        canvas: "#080c17",
        surface: "#0e1526",
        "surface-2": "#141d33",
        line: "rgba(148, 163, 184, 0.14)",
        brand: {
          50: "#eafff6",
          100: "#c9ffe9",
          200: "#94ffd4",
          300: "#57f7ba",
          400: "#22e39e",
          500: "#0bc484",
          600: "#009e6b",
          700: "#027a55",
          800: "#075f45",
          900: "#084e3a",
        },
        ink: {
          100: "#f1f5fb",
          200: "#d7dfee",
          300: "#aab6cc",
          400: "#7c8aa5",
          500: "#5a6884",
        },
      },
      fontFamily: {
        sans: [
          "Inter",
          "system-ui",
          "-apple-system",
          "Segoe UI",
          "Roboto",
          "Helvetica Neue",
          "Arial",
          "sans-serif",
        ],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "Consolas", "monospace"],
      },
      boxShadow: {
        card: "0 1px 0 0 rgba(255,255,255,0.04) inset, 0 20px 40px -24px rgba(0,0,0,0.7)",
        glow: "0 0 0 1px rgba(34,227,158,0.35), 0 12px 40px -12px rgba(34,227,158,0.35)",
      },
      backgroundImage: {
        "radial-fade":
          "radial-gradient(1200px 600px at 10% -10%, rgba(11,196,132,0.16), transparent 60%), radial-gradient(1000px 500px at 100% 0%, rgba(56,120,255,0.14), transparent 55%)",
      },
      keyframes: {
        "fade-up": {
          "0%": { opacity: "0", transform: "translateY(8px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        shimmer: {
          "100%": { transform: "translateX(100%)" },
        },
      },
      animation: {
        "fade-up": "fade-up 0.35s ease-out both",
      },
    },
  },
  plugins: [],
};
