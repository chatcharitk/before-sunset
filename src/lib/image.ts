/** Photo shrunk to at most `max` px on the long side, as a JPEG data URL (phone photos are often 5+ MB). */
export function shrink(file: File, max = 1400, quality = 0.82): Promise<string> {
  return new Promise((ok, fail) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      const g = c.getContext('2d');
      if (!g) { fail(new Error('canvas')); return; }
      g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0, c.width, c.height);
      ok(c.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => { URL.revokeObjectURL(url); fail(new Error('image')); };
    img.src = url;
  });
}

/** URL of a set menu photo. */
export const photoUrl = (id: string) => `/api/public/photos/${encodeURIComponent(id)}`;
