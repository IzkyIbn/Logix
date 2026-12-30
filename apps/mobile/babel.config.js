// NativeWind compiles className props at build time.
// Resolve react-native-css-interop's Babel plugin directly and reuse @babel/plugin-transform-react-jsx
// from babel-preset-expo so pnpm strict isolation never loses it during release bundling.
const cssInteropBabelPlugin = require("react-native-css-interop/dist/babel-plugin").default;
const reactJsxPlugin = require.resolve("@babel/plugin-transform-react-jsx", {
  paths: [require.resolve("babel-preset-expo")],
});

module.exports = function (api) {
  api.cache(true);
  return {
    presets: [["babel-preset-expo", { jsxImportSource: "nativewind" }]],
    plugins: [
      cssInteropBabelPlugin,
      [
        reactJsxPlugin,
        {
          runtime: "automatic",
          importSource: "react-native-css-interop",
        },
      ],
      "react-native-reanimated/plugin",
    ],
  };
};
