import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        navy: {
          50: "#f0f3f8",
          100: "#d9e0ed",
          200: "#b3c1db",
          300: "#8da2c9",
          400: "#6783b7",
          500: "#4164a5",
          600: "#344f84",
          700: "#273b63",
          800: "#1B2A4A",
          900: "#0f1a2e",
        },
        teal: {
          50: "#e6f5f5",
          100: "#b3e0e2",
          200: "#80cbce",
          300: "#4db6bb",
          400: "#1aa1a7",
          500: "#0D7377",
          600: "#0a5c5f",
          700: "#084547",
          800: "#052e30",
          900: "#031718",
        },
        accent: {
          50: "#fdf3e8",
          100: "#f9dbb8",
          200: "#f5c389",
          300: "#f1ab59",
          400: "#E8913A",
          500: "#d07a25",
          600: "#a6621e",
          700: "#7d4916",
          800: "#53310f",
          900: "#2a1807",
        },
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
        mono: ["JetBrains Mono", "monospace"],
      },
    },
  },
  plugins: [],
};

export default config;
