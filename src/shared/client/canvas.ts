/** Where to draw on a canvas; throws when the browser has no memory left for one. */
export function drawingOn(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const context = canvas.getContext("2d");
  if (!context) throw new Error("The browser gave nothing to draw on");
  return context;
}
