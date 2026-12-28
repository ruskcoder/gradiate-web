/**
 * A user-supplied link as an absolute http(s) URL, or '' when it isn't one.
 * Saved links end up in an `href`, where a `javascript:` URL would run as code.
 */
export function safeHttpUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return ''
  const text = value.trim()
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(text) ? text : `https://${text}`)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : ''
  } catch {
    return ''
  }
}
