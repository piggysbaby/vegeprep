import { Platform } from 'react-native';

export interface PreparedFridgeImage {
  base64?: string;
  mimeType: string;
  photoUri: string;
  width?: number;
  height?: number;
}

function stripDataUrlPrefix(raw?: string | null): { base64?: string; mimeType?: string } {
  if (!raw) return {};
  const trimmed = raw.trim();
  const match = trimmed.match(/^data:([^;]+);base64,(.+)$/i);
  if (match) {
    return { mimeType: match[1].toLowerCase(), base64: match[2].replace(/\s+/g, '') };
  }
  return { base64: trimmed.replace(/\s+/g, '') };
}

/**
 * Normalizes and downscales a captured/picked fridge image into a clean JPEG base64 payload
 * (<= 1280px longest edge) so iPhone Safari / Web uploads never fail due to huge 12MP files,
 * missing `asset.base64`, or unsupported formats, while preserving exact dimensions for
 * pixel-accurate bounding-box overlays.
 */
export async function prepareImageForGemini(input: {
  uri: string;
  base64?: string | null;
  mimeType?: string | null;
  width?: number | null;
  height?: number | null;
}): Promise<PreparedFridgeImage> {
  const { uri, base64, mimeType, width, height } = input;

  if (Platform.OS === 'web' && typeof document !== 'undefined' && typeof Image !== 'undefined') {
    try {
      const srcUrl =
        uri ||
        (base64
          ? base64.startsWith('data:')
            ? base64
            : `data:${mimeType || 'image/jpeg'};base64,${base64}`
          : '');

      if (srcUrl) {
        const resized = await compressImageOnWeb(srcUrl, 1280, 0.82);
        if (resized) {
          return resized;
        }
      }
    } catch {
      // Fall through to raw base64/URI extraction below
    }
  }

  const fromBase64 = stripDataUrlPrefix(base64);
  if (fromBase64.base64) {
    return {
      base64: fromBase64.base64,
      mimeType: fromBase64.mimeType || mimeType || 'image/jpeg',
      photoUri: uri,
      width: width ?? undefined,
      height: height ?? undefined,
    };
  }

  // Some web pickers put the data URL directly inside `uri` and leave `base64` undefined
  const fromUri = stripDataUrlPrefix(uri);
  if (uri.startsWith('data:') && fromUri.base64) {
    return {
      base64: fromUri.base64,
      mimeType: fromUri.mimeType || mimeType || 'image/jpeg',
      photoUri: uri,
      width: width ?? undefined,
      height: height ?? undefined,
    };
  }

  return {
    base64: undefined,
    mimeType: mimeType || 'image/jpeg',
    photoUri: uri,
    width: width ?? undefined,
    height: height ?? undefined,
  };
}

function compressImageOnWeb(
  srcUrl: string,
  maxEdge: number,
  quality: number
): Promise<PreparedFridgeImage | null> {
  return new Promise((resolve) => {
    const img = new window.Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const natW = img.naturalWidth || img.width || 800;
        const natH = img.naturalHeight || img.height || 600;
        const scale = Math.min(1, maxEdge / Math.max(natW, natH));
        const targetW = Math.max(1, Math.round(natW * scale));
        const targetH = Math.max(1, Math.round(natH * scale));

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        const commaIdx = dataUrl.indexOf(',');
        const cleanBase64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
        resolve({
          base64: cleanBase64,
          mimeType: 'image/jpeg',
          photoUri: dataUrl,
          width: targetW,
          height: targetH,
        });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = srcUrl;
  });
}
