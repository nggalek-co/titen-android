module.exports = {
  content: ["./index.tsx", "./ui/*.tsx"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        primary: { DEFAULT: "#0071E3", foreground: "#FFFFFF" },
        foreground: "#1C1C1E",
        muted: { DEFAULT: "#F2F2F7", foreground: "#6E6E73" },
        secondary: { DEFAULT: "#F2F2F7", foreground: "#1C1C1E" },
        accent: { DEFAULT: "#E8F1FC", foreground: "#0071E3" },
        border: "rgba(60, 60, 67, 0.12)",
        background: "#FFFFFF",
        destructive: "#FF3B30",
      },
    },
  },
};
