import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  future: {
    hoverOnlyWhenSupported: true,
  },
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        canvas: "var(--color-canvas)",
        "canvas-soft": "var(--color-canvas-soft)",
        surface: "var(--color-surface)",
        panel: "var(--color-panel)",
        ink: "var(--color-ink)",
        muted: "var(--color-muted)",
        line: "var(--color-line)",
        primary: "#4169e1",
        "primary-hover": "var(--color-primary-hover)",
        ice: "#cfeff2",
        sky: "#8fcdf3",
        cornflower: "#6fa8e8",
        navy: "#1d3557",
        white: "#ffffff",
        night: "#0d1829",
        mist: "#f4f8fb",
        danger: "var(--color-danger)",
      },
      fontFamily: {
        sans: ["var(--font-poppins)", "ui-sans-serif", "system-ui", "sans-serif"],
        display: ["var(--font-poppins)", "ui-sans-serif", "system-ui", "sans-serif"],
        brand: ["var(--font-brand)", "Georgia", "serif"],
      },
      transitionDuration: {
        fast: "150ms",
        normal: "200ms",
        slow: "250ms",
      },
    },
  },
  plugins: [],
};

export default config;
