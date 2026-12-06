import QRCodeLib from "qrcode";

export type ErrorCorrectionLevel = "L" | "M" | "Q" | "H";

export function isFinderPattern(row: number, col: number, moduleCount: number): boolean {
  if (row < 8 && col < 8) return true;
  if (row < 8 && col >= moduleCount - 8) return true;
  if (row >= moduleCount - 8 && col < 8) return true;
  return false;
}

export function isCenterCutout(
  row: number,
  col: number,
  moduleCount: number,
  cutoutRatio: number = 0.22
): boolean {
  if (cutoutRatio <= 0) return false;
  const center = (moduleCount - 1) / 2;
  const radius = (moduleCount * cutoutRatio) / 2;
  const dist = Math.hypot(row - center, col - center);
  return dist <= radius;
}

export function generateQrMatrix(
  text: string,
  level: ErrorCorrectionLevel = "Q",
  hasCutout: boolean = false
): { matrix: boolean[][]; moduleCount: number } {
  try {
    const qr = QRCodeLib.create(text || " ", {
      errorCorrectionLevel: level,
    });
    const size = qr.modules.size;
    const matrix: boolean[][] = [];

    for (let r = 0; r < size; r++) {
      const row: boolean[] = [];
      for (let c = 0; c < size; c++) {
        row.push(Boolean(qr.modules.get(r, c)));
      }
      matrix.push(row);
    }

    return { matrix, moduleCount: size };
  } catch (err) {
    const fallbackLevel: ErrorCorrectionLevel = hasCutout ? (level === "H" ? "Q" : "M") : "L";
    console.warn("QR generation with level", level, `failed, falling back to ${fallbackLevel}:`, err);
    const qr = QRCodeLib.create(text || " ", {
      errorCorrectionLevel: fallbackLevel,
    });
    const size = qr.modules.size;
    const matrix: boolean[][] = [];
    for (let r = 0; r < size; r++) {
      const row: boolean[] = [];
      for (let c = 0; c < size; c++) {
        row.push(Boolean(qr.modules.get(r, c)));
      }
      matrix.push(row);
    }
    return { matrix, moduleCount: size };
  }
}
