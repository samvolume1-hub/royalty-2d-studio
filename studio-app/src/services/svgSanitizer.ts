/**
 * Sanitizes imported SVG markup before rendering in previews or inserting into scenes.
 * Strips script tags, foreignObject, inline event handlers, and javascript: URIs.
 */
export function sanitizeSvg(rawSvg: string): { safeSvg: string; warnings: string[] } {
  const warnings: string[] = [];
  if (!rawSvg || typeof rawSvg !== 'string') {
    return { safeSvg: '', warnings: ['Empty SVG content.'] };
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(rawSvg, 'image/svg+xml');
  const parseError = doc.querySelector('parsererror');
  if (parseError) {
    return { safeSvg: '', warnings: ['Invalid SVG XML structure.'] };
  }

  const root = doc.documentElement;
  if (root.tagName.toLowerCase() !== 'svg') {
    return { safeSvg: '', warnings: ['Root element is not <svg>.'] };
  }

  const forbiddenTags = ['script', 'foreignobject', 'iframe', 'object', 'embed', 'link', 'meta'];
  for (const tag of forbiddenTags) {
    const nodes = Array.from(root.querySelectorAll(tag));
    if (nodes.length > 0) {
      warnings.push(`Removed ${nodes.length} unsafe <${tag}> element(s).`);
      nodes.forEach((n) => n.remove());
    }
  }

  const allElements = [root, ...Array.from(root.querySelectorAll('*'))];
  for (const el of allElements) {
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      const val = attr.value.trim().toLowerCase();
      if (name.startsWith('on')) {
        el.removeAttribute(attr.name);
        warnings.push(`Removed inline event handler "${attr.name}".`);
      } else if ((name === 'href' || name === 'xlink:href' || name === 'src') && val.startsWith('javascript:')) {
        el.removeAttribute(attr.name);
        warnings.push(`Removed unsafe javascript: URI on "${attr.name}".`);
      }
    }
  }

  const serializer = new XMLSerializer();
  return { safeSvg: serializer.serializeToString(root), warnings };
}

export function sanitizeFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^_+|_+$/g, '') || 'royalty_export';
}
