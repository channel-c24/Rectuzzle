import type { Rect } from './types';

export function rectArea(rect: Rect): number {
  return rect.width * rect.height;
}
