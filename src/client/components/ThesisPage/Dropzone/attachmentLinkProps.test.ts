import { describe, it, expect } from 'vitest'

import { isStoredAttachment } from './attachmentLinkProps'

describe('isStoredAttachment', () => {
  it.each([
    ['a stored file', { id: '1', filename: 'f', name: 'plan.pdf' }],
    ['a stored link', { id: '2', url: 'https://example.com', name: 'link' }],
    ['a link not yet saved', { url: 'https://example.com', name: 'link' }],
  ])('accepts %s', (_, file) => {
    expect(isStoredAttachment(file)).toBe(true)
  })

  it.each([
    ['a file picked for upload', new File(['x'], 'plan.pdf')],
    ['a missing attachment', null],
    ['an attachment not loaded', undefined],
  ])('rejects %s', (_, file) => {
    expect(isStoredAttachment(file)).toBe(false)
  })
})
