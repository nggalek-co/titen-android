module.exports = require("nativewind/metro").withNativeWind(
  require("expo/metro-config").getDefaultConfig(__dirname),
  { input: "./global.css" },
);
