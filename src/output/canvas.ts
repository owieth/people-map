export type Color = readonly [red: number, green: number, blue: number];

/** White all over. Null when this browser cannot make a canvas this large. */
export function createCanvas(
  width: number,
  height: number
): CanvasRenderingContext2D | null {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  try {
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return null;
    context.fillStyle = '#fff';
    context.fillRect(0, 0, width, height);
    // Above the limit, some browsers draw nothing and report no error. Others
    // change the colours they read a little, to prevent fingerprinting.
    const [red] = context.getImageData(width - 1, height - 1, 1, 1).data;
    if (red > 200) return context;
  } catch {
    // The same as a canvas that stays empty.
  }
  releaseCanvas(canvas);
  return null;
}

/** Safari frees the memory of a canvas late unless it is empty. */
export function releaseCanvas(canvas: HTMLCanvasElement): void {
  canvas.width = 0;
  canvas.height = 0;
}

/** Of a square in the middle, half as wide as `side`, around `x` and `y`. */
export function getMiddleColor(
  context: CanvasRenderingContext2D,
  { x, y, side }: { x: number; y: number; side: number }
): Color {
  const size = Math.max(1, Math.round(side / 2));
  const { data } = context.getImageData(
    Math.round(x - size / 2),
    Math.round(y - size / 2),
    size,
    size
  );
  const total = [0, 0, 0];
  for (let index = 0; index < data.length; index += 4) {
    total[0] += data[index];
    total[1] += data[index + 1];
    total[2] += data[index + 2];
  }
  const count = data.length / 4;
  return [total[0] / count, total[1] / count, total[2] / count];
}

/** Mean difference per channel of two canvases or areas of the same size. */
export function getDifference(
  one: Uint8ClampedArray,
  other: Uint8ClampedArray
): number {
  let total = 0;
  for (let index = 0; index < one.length; index += 1)
    total += Math.abs(one[index] - other[index]);
  return total / one.length;
}
