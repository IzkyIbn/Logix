// Lets TypeScript accept stylesheet and static image asset imports in React Native / Expo.
declare module "*.css";
declare module "*.png" {
  const src: number;
  export default src;
}
declare module "*.jpg" {
  const src: number;
  export default src;
}
declare module "*.jpeg" {
  const src: number;
  export default src;
}
