import { describe, expect, it } from 'vitest'
import { describePasswordStrength } from './passwordStrength'

describe('describePasswordStrength', () => {
  it('says nothing for an empty field', () => {
    expect(describePasswordStrength('')).toBeNull()
  })

  it.each(['abc', 'Short1!xy'])('calls %s weak: under 10 characters', (password) => {
    expect(describePasswordStrength(password)?.level).toBe('weak')
  })

  it('calls a long but repetitive password weak', () => {
    expect(describePasswordStrength('aaaaaaaaaaaaaaaaaaaa')?.level).toBe('weak')
    expect(describePasswordStrength('abababababababab')?.level).toBe('weak')
  })

  it('calls 10–11 characters fair', () => {
    expect(describePasswordStrength('Abcdef12!x')?.level).toBe('fair')
  })

  it('calls 12+ characters with little variety fair', () => {
    expect(describePasswordStrength('lowercaseonly')?.level).toBe('fair')
  })

  it('calls 12+ characters with three kinds of character strong', () => {
    expect(describePasswordStrength('Correct7horse')?.level).toBe('strong')
  })

  it('calls 16+ characters strong whatever they are', () => {
    expect(describePasswordStrength('a quiet blue river')?.level).toBe('strong')
  })

  it('counts characters, not UTF-16 units, so emoji are not double-counted', () => {
    expect(describePasswordStrength('🙂🙃😀😁😂🤣😃😄😅')?.level).toBe('weak') // 9 characters
  })

  it('gives a short label for each level', () => {
    expect(describePasswordStrength('abc')?.label).toBe('Weak: short or repetitive. Try Generate.')
    expect(describePasswordStrength('Abcdef12!x')?.label).toBe('Fair: a longer password is safer.')
    expect(describePasswordStrength('Correct7horse')?.label).toBe('Strong')
  })
})
