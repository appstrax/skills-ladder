/** A horizontal run of same-coloured pixels: one rect instead of one per cell. */
export interface PixelRun {
  x: number;
  y: number;
  w: number;
  /** The palette letter, e.g. `K` for outline. */
  cell: string;
}

/** Pixel art written as rows of palette letters, `.` for clear, turned into runs to draw. */
export function toPixelRuns(rows: readonly string[]): PixelRun[] {
  const runs: PixelRun[] = [];
  rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const cell = row[x];
      let w = 1;
      while (row[x + w] === cell) w++;
      if (cell !== '.') runs.push({ x, y, w, cell });
      x += w;
    }
  });
  return runs;
}
