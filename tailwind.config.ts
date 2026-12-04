import type { Config } from "tailwindcss";

export default {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    fontFamily: { sans: ['"Plus Jakarta Sans Variable"', '"Segoe UI"', "Arial", "sans-serif"] },
    extend: {
      colors: {
        hire: {
          DEFAULT: "var(--blue)", dark: "var(--blue-dark)", pale: "var(--pale)",
          canvas: "var(--tint)", ink: "var(--ink)", muted: "var(--muted)", line: "var(--line)",
        },
      },
    },
  },
  plugins: [],
} satisfies Config;
