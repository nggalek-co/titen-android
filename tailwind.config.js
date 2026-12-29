module.exports = {
  content: ["./index.js", "./ui/*.tsx"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        primary: { DEFAULT: "#006953", foreground: "#ffffff" },
        foreground: "#162f2c",
        border: "#dce5df",
        background: "#ffffff",
        destructive: "#c43d36",
      },
    },
  },
};
