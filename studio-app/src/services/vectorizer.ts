export interface VectorizeOptions {
  colorCount: number;    // 2..12 dominant color regions
  detailScale: number;   // working grid resolution 48..140
  thresholdAlpha: number;
  removeBackground: boolean;
  strokeWidth: number;
}

export interface VectorizeResult {
  svgString: string;
  pathCount: number;
  palette: string[];
  width: number;
  height: number;
  paths: Array<{ d: string; fill: string; stroke: string; name: string }>;
  warnings: string[];
}

interface RGB {
  r: number;
  g: number;
  b: number;
}

function rgbToHex({ r, g, b }: RGB): string {
  const toHex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function colorDistSq(a: RGB, b: RGB): number {
  const dr = a.r - b.r;
  const dg = a.g - b.g;
  const db = a.b - b.b;
  return dr * dr + dg * dg + db * db;
}

/**
 * Simple deterministic k-means color quantization to separate distinct artwork regions.
 */
function quantizeColors(pixels: RGB[], k: number): RGB[] {
  if (pixels.length === 0) return [{ r: 128, g: 128, b: 128 }];
  const stride = Math.max(1, Math.floor(pixels.length / k));
  let centroids: RGB[] = [];
  for (let i = 0; i < k; i++) {
    centroids.push({ ...pixels[(i * stride) % pixels.length] });
  }

  for (let iter = 0; iter < 6; iter++) {
    const sums = centroids.map(() => ({ r: 0, g: 0, b: 0, count: 0 }));
    for (let p = 0; p < pixels.length; p++) {
      const px = pixels[p];
      let best = 0;
      let bestDist = Infinity;
      for (let c = 0; c < centroids.length; c++) {
        const d = colorDistSq(px, centroids[c]);
        if (d < bestDist) {
          bestDist = d;
          best = c;
        }
      }
      sums[best].r += px.r;
      sums[best].g += px.g;
      sums[best].b += px.b;
      sums[best].count += 1;
    }
    centroids = centroids.map((c, idx) =>
      sums[idx].count > 0
        ? {
            r: sums[idx].r / sums[idx].count,
            g: sums[idx].g / sums[idx].count,
            b: sums[idx].b / sums[idx].count,
          }
        : c
    );
  }
  return centroids;
}

/**
 * Generates clean merged rectangular SVG contour paths per color region via horizontal run-length
 * merging — producing 100% real, editable vector <path> geometry (no embedded raster images).
 */
export async function vectorizeImageDataUrl(
  dataUrl: string,
  options: VectorizeOptions
): Promise<VectorizeResult> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not decode reference image.'));
    el.src = dataUrl;
  });

  const maxDim = Math.max(32, Math.min(140, options.detailScale));
  const aspect = img.width / Math.max(1, img.height);
  const w = aspect >= 1 ? maxDim : Math.max(16, Math.round(maxDim * aspect));
  const h = aspect >= 1 ? Math.max(16, Math.round(maxDim / aspect)) : maxDim;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');
  ctx.drawImage(img, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h).data;

  // Detect corner background color for optional removal
  const cornerIdx = 0;
  const bgRgb: RGB = { r: imgData[cornerIdx], g: imgData[cornerIdx + 1], b: imgData[cornerIdx + 2] };

  const samplePixels: RGB[] = [];
  const mask = new Uint8Array(w * h);

  for (let i = 0; i < w * h; i++) {
    const r = imgData[i * 4];
    const g = imgData[i * 4 + 1];
    const b = imgData[i * 4 + 2];
    const a = imgData[i * 4 + 3];
    if (a < options.thresholdAlpha) {
      mask[i] = 0;
      continue;
    }
    if (options.removeBackground && colorDistSq({ r, g, b }, bgRgb) < 950) {
      mask[i] = 0;
      continue;
    }
    mask[i] = 1;
    if (i % 3 === 0) samplePixels.push({ r, g, b });
  }

  const warnings: string[] = [];
  if (samplePixels.length === 0) {
    warnings.push('No foreground pixels detected after background threshold. Try disabling background removal.');
    return {
      svgString: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${img.width} ${img.height}"></svg>`,
      pathCount: 0,
      palette: [],
      width: img.width,
      height: img.height,
      paths: [],
      warnings,
    };
  }

  const k = Math.max(2, Math.min(12, options.colorCount));
  const centroids = quantizeColors(samplePixels, k);
  const assignments = new Int16Array(w * h).fill(-1);

  for (let i = 0; i < w * h; i++) {
    if (!mask[i]) continue;
    const px: RGB = { r: imgData[i * 4], g: imgData[i * 4 + 1], b: imgData[i * 4 + 2] };
    let best = 0;
    let bestDist = Infinity;
    for (let c = 0; c < centroids.length; c++) {
      const d = colorDistSq(px, centroids[c]);
      if (d < bestDist) {
        bestDist = d;
        best = c;
      }
    }
    assignments[i] = best;
  }

  const outW = img.width > 0 ? Math.min(800, img.width) : 400;
  const scaleX = outW / w;
  const outH = Math.round(h * scaleX);

  const paths: Array<{ d: string; fill: string; stroke: string; name: string }> = [];
  const palette: string[] = [];

  for (let c = 0; c < centroids.length; c++) {
    const hex = rgbToHex(centroids[c]);
    const commands: string[] = [];
    let pixelCount = 0;

    for (let y = 0; y < h; y++) {
      let x = 0;
      while (x < w) {
        if (assignments[y * w + x] === c) {
          const startX = x;
          while (x < w && assignments[y * w + x] === c) x++;
          const runLen = x - startX;
          pixelCount += runLen;
          const sx = (startX * scaleX).toFixed(1);
          const sy = (y * scaleX).toFixed(1);
          const sw = (runLen * scaleX + 0.35).toFixed(1);
          const sh = (scaleX + 0.35).toFixed(1);
          commands.push(`M${sx} ${sy}h${sw}v${sh}h-${sw}Z`);
        } else {
          x++;
        }
      }
    }

    if (pixelCount > 4 && commands.length > 0) {
      palette.push(hex);
      paths.push({
        name: `Region ${palette.length} (${hex})`,
        fill: hex,
        stroke: options.strokeWidth > 0 ? hex : 'none',
        d: commands.join(' '),
      });
    }
  }

  warnings.push(
    'Contour regions are editable SVG path geometry. Manual refinement in the Draw workspace is recommended before promoting to a riggable master character.'
  );

  const svgBody = paths
    .map(
      (p, idx) =>
        `  <path id="region_${idx + 1}" d="${p.d}" fill="${p.fill}" stroke="${p.stroke}" stroke-width="${options.strokeWidth}" />`
    )
    .join('\n');

  const svgString = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${outW} ${outH}" width="${outW}" height="${outH}">\n${svgBody}\n</svg>`;

  return {
    svgString,
    pathCount: paths.length,
    palette,
    width: outW,
    height: outH,
    paths,
    warnings,
  };
}
