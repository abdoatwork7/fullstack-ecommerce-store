import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'
const db = new PrismaClient()
const { ADMIN_USERNAME: username, ADMIN_PASSWORD: password } = process.env
if (!username || !password || password.length < 10) throw new Error('Set ADMIN_USERNAME and ADMIN_PASSWORD (10+ characters) in .env')
const passwordHash = await bcrypt.hash(password, 12)
await db.adminUser.upsert({ where: { username }, update: { passwordHash }, create: { username, passwordHash } })
// [slug, name, category, price, extra]. Sample data only.
const rows = [
  ['tote', 'Canvas tote', 'Accessories', 350, { featured: true, compareAtPrice: 450, variantName: 'Colour', variantOptions: ['Natural', 'Black'] }],
  ['tee', 'Cotton T-shirt', 'Clothing', 400, { featured: true, variantName: 'Size', variantOptions: ['S', 'M', 'L', 'XL'] }],
  ['mug', 'Ceramic mug', 'Home', 220, { featured: true }],
  ['lamp', 'Desk lamp', 'Home', 950, { featured: true }],
  ['bottle', 'Steel bottle', 'Accessories', 480],
  ['notebook', 'Linen notebook', 'Stationery', 180],
  ['pens', 'Gel pen set', 'Stationery', 120, { stockQuantity: 0 }],
  ['hoodie', 'Fleece hoodie', 'Clothing', 900, { variantName: 'Size', variantOptions: ['M', 'L', 'XL'] }],
]
for (const [slug, name, cat, price, extra] of rows) {
  const category = await db.category.upsert({ where: { name: cat }, update: {}, create: { name: cat, slug: cat.toLowerCase() } })
  await db.product.upsert({ where: { slug }, update: {}, create: { slug, name, price, categoryId: category.id, description: `Sample description for ${name}.`, stockQuantity: 20, ...extra } })
}
await db.$disconnect()
