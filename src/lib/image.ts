/** Largest raw image accepted before client-side resizing. */
export const MAX_ANNOUNCEMENT_IMAGE_BYTES = 15 * 1024 * 1024

/**
 * Resizes an uploaded announcement background or poster image while preserving its aspect ratio,
 * returning a compact JPEG data URL (~80–300 KB) suitable for Postgres storage and fast AZONE loading.
 */
export async function announcementImageDataUrl(file: File, maxDim = 1280, quality = 0.82): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Please choose a JPG, PNG, or WebP image.')
  if (file.size > MAX_ANNOUNCEMENT_IMAGE_BYTES) throw new Error('That image is too large (max 15 MB).')

  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error("Couldn't read that image. Try a JPG, PNG, or WebP file.")
  })

  const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height))
  const width = Math.max(1, Math.round(bitmap.width * scale))
  const height = Math.max(1, Math.round(bitmap.height * scale))

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, width, height)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()

  let url = canvas.toDataURL('image/jpeg', quality)
  if (url.length > 1_400_000) url = canvas.toDataURL('image/jpeg', 0.68)
  if (url.length > 1_550_000) throw new Error('Compressed image is still too large. Please try a smaller image.')
  return url
}
