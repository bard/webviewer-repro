/**
 * Create a base URL for the application
 * @returns Full URL to the app (e.g. https://example.com)
 */
export function baseUrl(): string {
  if (typeof window === 'undefined') {
    return ''
  }

  const {protocol, host} = window.location

  return `${protocol}//${host}`
}

/**
 * Utility for conditional classes
 *
 * Copied from https://github.com/shadcn/ui
 *
 * @param inputs List of classes (trueish values are included, falsey excluded)
 * @returns Combined class string
 */
export function cn(...inputs: Array<string | boolean | null | undefined>) {
  return inputs.filter(Boolean).join(' ')
}
