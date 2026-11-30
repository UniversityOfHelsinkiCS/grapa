const MAX_ATTACHMENT_URL_LENGTH = 2048

export const isValidAttachmentUrl = (value: unknown): value is string => {
  if (typeof value !== 'string' || value.length > MAX_ATTACHMENT_URL_LENGTH) {
    return false
  }

  try {
    const { protocol } = new URL(value)
    return protocol === 'http:' || protocol === 'https:'
  } catch {
    return false
  }
}

export const isAttachmentLink = (value: unknown): value is { url: unknown } =>
  typeof value === 'object' &&
  value !== null &&
  'url' in value &&
  Boolean((value as { url?: unknown }).url)
