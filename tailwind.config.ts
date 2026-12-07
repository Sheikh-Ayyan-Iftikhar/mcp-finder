import type { Config } from "tailwindcss";

const c = (v: string) => `rgb(var(--${v}) / <alpha-value>)`;

const config: Config = {
  darkMode: ["class"],
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        background: c("background"),
        sidebar: c("sidebar"),
        card: c("card"),
        border: c("border"),
        "border-strong": c("border-strong"),
        foreground: c("foreground"),
        "muted-foreground": c("muted-foreground"),
        accent: c("accent"),
        "accent-foreground": c("accent-foreground"),
        success: c("success"),
        warning: c("warning"),
        destructive: c("destructive"),
      },
      fontFamily: {
        sans: ["Inter Variable", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["JetBrains Mono", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      borderRadius: { sm: "6px", md: "8px", lg: "12px", xl: "16px" },
      keyframes: {
        rise: { from: { opacity: "0", transform: "translateY(16px)" }, to: { opacity: "1", transform: "none" } },
        shimmer: { "100%": { transform: "translateX(100%)" } },
      },
      animation: { rise: "rise 300ms cubic-bezier(0.16,1,0.3,1) both" },
    },
  },
  plugins: [],
};
export default config;
