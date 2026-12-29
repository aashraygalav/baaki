import type { GestureResponderEvent } from 'react-native';

// Native presses expose locationX/Y. Browser clicks expose offsetX/Y on the same surface.
export function plotPoint(event: GestureResponderEvent) {
  const pointer = event.nativeEvent as GestureResponderEvent['nativeEvent'] & {
    offsetX?: number;
    offsetY?: number;
    detail?: number;
  };
  if (pointer.detail === 0 && pointer.offsetX !== undefined) return null;
  const x = pointer.locationX ?? pointer.offsetX;
  const y = pointer.locationY ?? pointer.offsetY;
  return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
}
