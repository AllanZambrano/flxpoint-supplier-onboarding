import { describe, expect, it } from 'vitest'
import { isW9File } from '../Business'

describe('W-9 upload', () => {
  it('takes a PDF or a photo and refuses anything else', () => {
    expect(isW9File('w9_signed.PDF')).toBe(true)
    expect(isW9File('w9.jpeg')).toBe(true)
    expect(isW9File('price-list.csv')).toBe(false)
    expect(isW9File('w9.docx')).toBe(false)
  })
})
