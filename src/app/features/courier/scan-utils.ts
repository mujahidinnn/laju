import { checkResi } from '../../core/domain/resi';

/** Finds a valid Laju tracking number in scanned text: a bare resi, or a tracking URL containing one. */
export function extractResi(text: string): string | null {
  for (const m of text.toUpperCase().matchAll(/LJ\d{10}/g)) if (checkResi(m[0]) === 'ok') return m[0];
  return null;
}

/** Minimal shape of the platform BarcodeDetector (not in lib.dom yet). */
export interface Detector {
  detect(source: ImageBitmapSource): Promise<{ rawValue: string }[]>;
}

export function createDetector(): Detector | null {
  const Ctor = (globalThis as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector;
  try {
    return Ctor ? new Ctor({ formats: ['qr_code', 'code_128'] }) : null;
  } catch {
    return null;
  }
}
