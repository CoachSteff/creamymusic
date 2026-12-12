// Slider keys from the WAI-ARIA APG slider pattern, plus Shift for fine steps.
// Returns a step multiple, or 'min' / 'max' for Home and End, or null for keys the slider ignores.
export function sliderKey(e: { key: string; shiftKey: boolean }): number | 'min' | 'max' | null {
  const fine = e.shiftKey ? 0.1 : 1
  switch (e.key) {
    case 'ArrowUp':
    case 'ArrowRight':
      return fine
    case 'ArrowDown':
    case 'ArrowLeft':
      return -fine
    case 'PageUp':
      return 10
    case 'PageDown':
      return -10
    case 'Home':
      return 'min'
    case 'End':
      return 'max'
    default:
      return null
  }
}
