// Products come from the API.
// Placeholder artwork. Replace `images` with e.g. ['images/lamp-1.jpg'] (files in /public).
const art = (label, hue) => [0, 1, 2].map((i) => 'data:image/svg+xml,' + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 500"><rect width="400" height="500" fill="hsl(${hue},24%,${93 - i * 5}%)"/><ellipse cx="200" cy="370" rx="${110 - i * 15}" ry="14" fill="hsl(${hue},20%,70%)"/><rect x="${115 + i * 15}" y="${150 + i * 25}" width="${170 - i * 30}" height="${215 - i * 25}" rx="${20 + i * 35}" fill="hsl(${hue},32%,48%)"/><text x="200" y="440" text-anchor="middle" font-family="sans-serif" font-size="22">${label}</text></svg>`))
export const PRODUCTS = []
export const CATEGORIES = []
export async function loadProducts() {
  const res = await fetch('/api/products')
  if (!res.ok) throw new Error()
  const data = await res.json()
  PRODUCTS.splice(0, PRODUCTS.length, ...data.map((p) => ({
    ...p, id: p.slug, dbId: p.id, category: p.category.name, originalPrice: p.compareAtPrice, added: p.createdAt, inStock: p.stockQuantity > 0,
    images: p.images.length ? p.images : art(p.name, (p.id * 47) % 360),
    variants: p.variantOptions.length ? { name: p.variantName || 'Option', options: p.variantOptions } : null,
  })))
  CATEGORIES.splice(0, CATEGORIES.length, ...new Set(PRODUCTS.map((p) => p.category)))
}
