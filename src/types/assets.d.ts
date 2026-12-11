/**
 * Metro resolves `.wav` imports to an asset module id (a number). Declaring it
 * here keeps the sound module typed without pulling in a new dependency.
 */
declare module '*.wav' {
  const asset: number;
  export default asset;
}

/** Metro resolves bundled `.ttf` font files to an asset module id as well. */
declare module '*.ttf' {
  const asset: number;
  export default asset;
}
