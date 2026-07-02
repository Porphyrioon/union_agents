/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,html}",
  ],
  theme: {
    extend: {
      colors: {
        "uas-cyan":  "#4cc9d8",
        "uas-green": "#7ddc9a",
        "uas-amber": "#e8c36a",
        "uas-red":   "#ef7d7d",
        "uas-violet":"#a88cf2",
      },
      fontFamily: {
        sans: ["Inter","Noto Sans SC","Segoe UI","Microsoft YaHei UI","system-ui","sans-serif"],
        mono: ["JetBrains Mono","Cascadia Code","Fira Code","monospace"],
      },
      backdropBlur: {
        xs: "4px",
      },
    },
  },
  daisyui: {
    themes: [
      {
        "uas-dark": {
          "primary":          "#4cc9d8",
          "primary-content":  "#060f17",
          "secondary":        "#a88cf2",
          "secondary-content":"#060f17",
          "accent":           "#7ddc9a",
          "accent-content":   "#060f17",
          "neutral":          "#152f3c",
          "neutral-content":  "#dfecf3",
          "base-100":         "#060f17",
          "base-200":         "#0b1922",
          "base-300":         "#10242f",
          "base-content":     "#dfecf3",
          "info":             "#4cc9d8",
          "success":          "#7ddc9a",
          "warning":          "#e8c36a",
          "error":            "#ef7d7d",
        },
      },
    ],
    darkTheme: "uas-dark",
    base: true,
    styled: true,
    utils: true,
    logs: false,
  },
  plugins: [require("daisyui")],
}
