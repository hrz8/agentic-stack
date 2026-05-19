export function agentColorFor(slug: string): string {
  let h = 0;
  for (let i = 0; i < slug.length; i++) {
    h = (h * 31 + slug.charCodeAt(i)) >>> 0;
  }
  return `hsl(${h % 360} 70% 52%)`;
}

export function tenantColorFor(slug: string): string {
  let h = 0;
  for (let i = 0; i < slug.length; i++) {
    h = (h * 33 + slug.charCodeAt(i)) >>> 0;
  }
  return `hsl(${h % 360} 55% 48%)`;
}

export function tenantMark(slug: string): string {
  return slug.replace(/[^a-z0-9]/gi, '').slice(0, 2).toUpperCase();
}
