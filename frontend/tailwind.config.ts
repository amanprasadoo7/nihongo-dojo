import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        washi: {
          DEFAULT: "#FAF7F2",
          card: "#FFFFFF",
          border: "#E6DFD3",
          subtle: "#F3EDE3",
        },
        matcha: {
          DEFAULT: "#3E7B5A",
          dark: "#2C5A41",
          soft: "#EAF2ED",
        },
        vermilion: {
          DEFAULT: "#C9543F",
          dark: "#9E3E2D",
          soft: "#FBECE9",
        },
        sumi: "#1E2421",
        stone: "#6A706C",
      },
      fontFamily: {
        sans: ["var(--font-jakarta)", "system-ui", "sans-serif"],
        jp: ["var(--font-zen-maru)", "var(--font-jakarta)", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
