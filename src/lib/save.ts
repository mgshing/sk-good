export const XLSX_MIME =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export type SaveResult = 'shared' | 'downloaded' | 'cancelled' | 'failed';

interface ShareCapableNavigator {
  canShare?: (data?: ShareData) => boolean;
  share?: (data?: ShareData) => Promise<void>;
}

function isAbortError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const name = (error as { name?: string }).name;
  return name === 'AbortError';
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  ) as ArrayBuffer;
}

function download(blob: Blob, fileName: string): SaveResult {
  try {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.rel = 'noopener';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return 'downloaded';
  } catch {
    return 'failed';
  }
}

export async function saveWorkbook(
  bytes: Uint8Array,
  fileName: string,
): Promise<SaveResult> {
  const buffer = toArrayBuffer(bytes);
  const blob = new Blob([buffer], { type: XLSX_MIME });
  const nav = (typeof navigator === 'undefined' ? undefined : navigator) as
    | ShareCapableNavigator
    | undefined;

  if (nav && typeof nav.canShare === 'function' && typeof nav.share === 'function') {
    try {
      const file = new File([blob], fileName, { type: XLSX_MIME });
      if (nav.canShare({ files: [file] })) {
        await nav.share({ files: [file], title: fileName });
        return 'shared';
      }
    } catch (error) {
      if (isAbortError(error)) return 'cancelled';
    }
  }

  return download(blob, fileName);
}
