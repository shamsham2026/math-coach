const MAX_DIMENSION = 2048;
const TARGET_BYTES = 2_500_000;
const QUALITIES = [0.88, 0.8, 0.72, 0.64];

export function isHeicPhoto(file: Pick<File, "name" | "type">): boolean {
  return /image\/hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name);
}

async function decode(file: File): Promise<ImageBitmap | HTMLImageElement> {
  try {
    return await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      return image;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

function canvasBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
}

/**
 * Re-encode in the browser before upload: shrink phone photos, convert
 * BMP/WebP/GIF (and HEIC where Safari can decode it) to JPEG, and strip
 * EXIF/location metadata. If this browser cannot decode HEIC, return the
 * original file: Gemini accepts HEIC/HEIF directly, so Chrome still works.
 */
export async function preparePhotoForUpload(file: File): Promise<File> {
  let source: ImageBitmap | HTMLImageElement;
  try {
    source = await decode(file);
  } catch {
    return file;
  }
  try {
    const width = "naturalWidth" in source ? source.naturalWidth : source.width;
    const height = "naturalHeight" in source ? source.naturalHeight : source.height;
    if (!width || !height) return file;
    let scale = Math.min(1, MAX_DIMENSION / Math.max(width, height));
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      const context = canvas.getContext("2d");
      if (!context) return file;
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(source, 0, 0, canvas.width, canvas.height);
      for (const quality of QUALITIES) {
        const blob = await canvasBlob(canvas, quality);
        if (blob && (blob.size <= TARGET_BYTES || quality === QUALITIES[QUALITIES.length - 1])) {
          if (blob.size <= TARGET_BYTES || attempt === 2) {
            return new File([blob], "question.jpg", { type: "image/jpeg" });
          }
          break;
        }
      }
      scale *= 0.75;
    }
    return file;
  } finally {
    if ("close" in source) source.close();
  }
}
