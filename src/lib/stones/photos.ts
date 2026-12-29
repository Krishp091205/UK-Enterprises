/** The photos that can be shown: each signed one once, in the seller's order. */
export function shownPhotos(paths: string[] | null | undefined, urls: Map<string, string>): { path: string; url: string }[] {
  return [...new Set(paths ?? [])].flatMap((path) => {
    const url = urls.get(path)
    return url ? [{ path, url }] : []
  })
}
