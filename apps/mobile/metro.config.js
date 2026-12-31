// Expo's Metro config supports pnpm workspaces (packages/shared).
const { getDefaultConfig } = require("expo/metro-config");

module.exports = getDefaultConfig(__dirname);
