import { beforeEach, describe, expect, it } from 'vitest'
import { CLIPBOARD_CLEAR_AFTER_MS, createClipboardCleaner } from './clipboardCleaner'

/** Records writes; `refuse` makes writes fail like iOS does outside a tap. */
class FakeClipboard {
  writes: string[] = []
  refuse = false

  async writeText(text: string): Promise<void> {
    if (this.refuse) throw new DOMException('Not allowed', 'NotAllowedError')
    this.writes.push(text)
  }
}

describe('createClipboardCleaner', () => {
  let clipboard: FakeClipboard
  let time: number
  let cleaner: ReturnType<typeof createClipboardCleaner>

  beforeEach(() => {
    clipboard = new FakeClipboard()
    time = 1_000_000
    cleaner = createClipboardCleaner(clipboard, () => time)
  })

  it('clears 30 seconds after a copy', () => {
    expect(CLIPBOARD_CLEAR_AFTER_MS).toBe(30_000)
  })

  it('copies the value and schedules a clear', async () => {
    await cleaner.copy('s3cr3t')
    expect(clipboard.writes).toEqual(['s3cr3t'])
    expect(cleaner.isPending()).toBe(true)
  })

  it('does not clear before the time is up', async () => {
    await cleaner.copy('s3cr3t')
    time += CLIPBOARD_CLEAR_AFTER_MS - 1
    await cleaner.clearIfDue()
    expect(clipboard.writes).toEqual(['s3cr3t'])
  })

  it('clears once the time is up, then stops', async () => {
    await cleaner.copy('s3cr3t')
    time += CLIPBOARD_CLEAR_AFTER_MS
    await cleaner.clearIfDue()
    await cleaner.clearIfDue()
    expect(clipboard.writes).toEqual(['s3cr3t', ''])
    expect(cleaner.isPending()).toBe(false)
  })

  it('clears early when forced, e.g. on lock', async () => {
    await cleaner.copy('s3cr3t')
    await cleaner.clearIfDue(true)
    expect(clipboard.writes).toEqual(['s3cr3t', ''])
  })

  it('keeps the clear pending when the browser refuses, and retries later', async () => {
    await cleaner.copy('s3cr3t')
    time += CLIPBOARD_CLEAR_AFTER_MS
    clipboard.refuse = true
    await cleaner.clearIfDue()
    expect(cleaner.isPending()).toBe(true)

    clipboard.refuse = false
    await cleaner.clearIfDue()
    expect(clipboard.writes).toEqual(['s3cr3t', ''])
    expect(cleaner.isPending()).toBe(false)
  })

  it('a new copy restarts the 30 seconds', async () => {
    await cleaner.copy('first')
    time += 20_000
    await cleaner.copy('second')
    time += 20_000
    await cleaner.clearIfDue()
    expect(clipboard.writes).toEqual(['first', 'second'])
  })

  it('never touches the clipboard if the app copied nothing', async () => {
    time += 10 * CLIPBOARD_CLEAR_AFTER_MS
    await cleaner.clearIfDue()
    await cleaner.clearIfDue(true)
    expect(clipboard.writes).toEqual([])
  })

  it('a copy made while a clear is still in progress stays scheduled', async () => {
    // Tapping Copy runs the overdue clear (pointerup) and then the copy (click).
    let finishClear: () => void = () => {}
    const slow = {
      writes: [] as string[],
      writeText(text: string): Promise<void> {
        this.writes.push(text)
        return text === '' ? new Promise((resolve) => (finishClear = resolve)) : Promise.resolve()
      },
    }
    cleaner = createClipboardCleaner(slow, () => time)
    await cleaner.copy('first')
    time += CLIPBOARD_CLEAR_AFTER_MS

    const clearing = cleaner.clearIfDue()
    await cleaner.copy('second')
    finishClear()
    await clearing

    expect(cleaner.isPending()).toBe(true)
  })

  it('a failed copy schedules nothing and passes the error on', async () => {
    clipboard.refuse = true
    await expect(cleaner.copy('s3cr3t')).rejects.toThrow('Not allowed')
    expect(cleaner.isPending()).toBe(false)
  })
})
