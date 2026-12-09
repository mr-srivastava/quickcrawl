export function syncPlaygroundUrl(url: string) {
  if (typeof window === 'undefined') return;

  const next = new URL(window.location.href);
  const trimmed = url.trim();
  if (trimmed === '') {
    next.searchParams.delete('url');
  } else {
    next.searchParams.set('url', trimmed);
  }
  window.history.replaceState({}, '', next);
}

export function downloadText(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(objectUrl);
}
