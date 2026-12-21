/** Metro resolves bundled `.ttf` font files to an asset module id (a number). */
declare module '*.ttf' {
  const asset: number;
  export default asset;
}
