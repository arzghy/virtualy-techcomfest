import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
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
        primary: "var(--color-primary)",
        "primary-hover": "var(--color-primary-hover)",
        ice: "var(--color-ice)",
        sky: "var(--color-sky)",
        cornflower: "var(--color-cornflower)",
        navy: "var(--color-navy)",
        white: "var(--color-white)",
        danger: "var(--color-danger)",
      },
      fontFamily: {
        sans: ["var(--font-jakarta)", "ui-sans-serif", "system-ui", "sans-serif"],
        display: ["var(--font-bitter)", "Georgia", "serif"],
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
