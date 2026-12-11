import { buildLogoPieces, shadeHex, splitLogoWord } from '../../src/ui/BrandLogo';

describe('BrandLogo helpers', () => {
  it('splits the brand name into three puzzle pieces', () => {
    expect(splitLogoWord('Rectuzzle')).toEqual(['REC', 'TUZ', 'ZLE']);
  });

  it('keeps leftover letters in a shorter final piece', () => {
    expect(splitLogoWord('abcd')).toEqual(['ABC', 'D']);
  });

  it('gives neighbouring pieces different colors', () => {
    const pieces = buildLogoPieces('Rectuzzle');
    expect(new Set(pieces.map((piece) => piece.color)).size).toBe(pieces.length);
  });

  it('darkens colors for the tile edge', () => {
    expect(shadeHex('#FFFFFF', 0.5)).toBe('#808080');
    expect(shadeHex('#5BC0FF', 0)).toBe('#5BC0FF');
  });
});
