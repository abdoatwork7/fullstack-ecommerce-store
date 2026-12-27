import express from 'express'
import helmet from 'helmet'
import cors from 'cors'
import cookieParser from 'cookie-parser'
import { rateLimit } from 'express-rate-limit'
import { z } from 'zod'
import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { randomBytes } from 'node:crypto'

const { JWT_SECRET, FRONTEND_URL = 'http://localhost:5173', PORT = 4000, NODE_ENV } = process.env
if (!JWT_SECRET || JWT_SECRET.length < 32) throw new Error('JWT_SECRET must be at least 32 characters')
const FEE = z.coerce.number().int().min(0).parse(process.env.SHIPPING_FEE || 0)
export const db = new PrismaClient()
export const app = express()
app.use(helmet(), cors({ origin: FRONTEND_URL, credentials: true }), express.json({ limit: '50kb' }), cookieParser())
const fail = (status, message) => Object.assign(new Error(message), { status })
const limit = (max, options) => rateLimit({ ...options, windowMs: 15 * 60 * 1000, limit: max, message: { error: 'Too many attempts. Try again later.' } })
const id = (req) => z.coerce.number().int().positive().parse(req.params.id)

app.get('/api/products', async (req, res) => {
  const { q, category } = z.object({ q: z.string().max(100).optional(), category: z.string().max(100).optional() }).parse(req.query)
  res.json(await db.product.findMany({ where: { isActive: true, ...(q && { name: { contains: q, mode: 'insensitive' } }), ...(category && { category: { slug: category } }) }, include: { category: true }, orderBy: { createdAt: 'desc' } }))
})
app.get('/api/products/:slug', async (req, res) => {
  const p = await db.product.findFirst({ where: { slug: req.params.slug, isActive: true }, include: { category: true } })
  if (!p) throw fail(404, 'Product not found')
  res.json(p)
})
app.get('/api/store-settings', (req, res) => res.json({ shippingFee: FEE }))
app.get('/api/categories', async (req, res) => res.json(await db.category.findMany({ orderBy: { name: 'asc' } })))

const text = (min, max) => z.string().trim().min(min).max(max)
const Order = z.object({
  fullName: text(2, 100), address: text(10, 300), city: text(2, 80),
  phone: z.string().transform((s) => s.replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[\s-]/g, '')).pipe(z.string().regex(/^\+?\d{8,15}$/, 'Enter 8 to 15 digits')),
  email: z.union([z.literal(''), z.string().email().max(150)]).optional(),
  notes: z.string().max(500).optional(),
  paymentMethod: z.enum(['COD', 'INSTAPAY', 'WALLET']).default('COD'),
  items: z.array(z.object({ productId: z.number().int().positive(), quantity: z.number().int().min(1).max(99), variant: z.string().max(50).optional() })).min(1).max(50),
})

app.post('/api/orders', limit(20), async (req, res) => {
  const { items, notes, email, paymentMethod, ...who } = Order.parse(req.body)
  const order = await db.$transaction(async (tx) => {
    const lines = []
    // Sorted so concurrent orders lock products in the same order.
    for (const i of [...items].sort((a, b) => a.productId - b.productId)) {
      const p = await tx.product.findFirst({ where: { id: i.productId, isActive: true } })
      if (!p) throw fail(409, 'A product in your cart is no longer available')
      if (p.variantOptions.length ? !p.variantOptions.includes(i.variant) : i.variant) throw fail(400, `Choose a valid option for ${p.name}`)
      const { count } = await tx.product.updateMany({ where: { id: p.id, stockQuantity: { gte: i.quantity } }, data: { stockQuantity: { decrement: i.quantity } } })
      if (!count) throw fail(409, `Not enough stock for ${p.name}`)
      lines.push({ productId: p.id, productName: p.name, variant: i.variant || null, quantity: i.quantity, unitPrice: p.price, totalPrice: p.price * i.quantity })
    }
    const subtotal = lines.reduce((s, l) => s + l.totalPrice, 0)
    return tx.order.create({ data: {
     orderNumber: 'ORD-' + randomBytes(6).toString('hex').toUpperCase(),
subtotal,
shippingFee: FEE,
total: subtotal + FEE,
notes,
paymentMethod,
customer: { create: { ...who, email: email || null } },
items: { create: lines },
payments: { create: { provider: paymentMethod, amount: subtotal + FEE } },
    } })
  })
  res.status(201).json({ orderNumber: order.orderNumber, total: order.total, shippingFee: order.shippingFee })
})
app.get('/api/orders/track/:orderNumber', limit(60), async (req, res) => {
  const o = await db.order.findUnique({ where: { orderNumber: req.params.orderNumber }, select: { orderNumber: true, status: true, total: true, createdAt: true } })
  if (!o) throw fail(404, 'Order not found')
  res.json(o)
})

const cookie = { httpOnly: true, sameSite: 'strict', secure: NODE_ENV === 'production', path: '/api/admin' }
app.post('/api/admin/login', limit(5, { skipSuccessfulRequests: true }), async (req, res) => {
  const { username, password } = z.object({ username: text(1, 50), password: z.string().min(1).max(72) }).parse(req.body)
  const user = await db.adminUser.findUnique({ where: { username } })
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) throw fail(401, 'Wrong username or password')
  res.cookie('token', jwt.sign({ sub: user.id, role: user.role }, JWT_SECRET, { expiresIn: '8h' }), { ...cookie, maxAge: 8 * 3600e3 }).json({ username })
})
app.post('/api/admin/logout', (req, res) => res.clearCookie('token', cookie).status(204).end())
app.use('/api/admin', (req, res, next) => {
  let user
  try { user = jwt.verify(req.cookies.token, JWT_SECRET, { algorithms: ['HS256'] }) } catch { throw fail(401, 'Sign in required') }
  if (user.role !== 'admin') throw fail(403, 'Not allowed')
  next()
})

app.get('/api/admin/dashboard', async (req, res) => {
  const [orders, pending, products, revenue, recent] = await Promise.all([
    db.order.count(), db.order.count({ where: { status: 'PENDING' } }), db.product.count({ where: { isActive: true } }),
    db.order.aggregate({ _sum: { total: true }, where: { paymentStatus: 'PAID' } }),
    db.order.findMany({ take: 10, orderBy: { createdAt: 'desc' }, include: { customer: true } }),
  ])
  res.json({ orders, pending, products, revenue: revenue._sum.total || 0, recent })
})
const Status = z.enum(['PENDING', 'CONFIRMED', 'SHIPPED', 'DELIVERED', 'CANCELLED'])
app.get('/api/admin/orders', async (req, res) => {
  const { status, q } = z.object({ status: Status.optional(), q: z.string().max(100).optional() }).parse(req.query)
  res.json(await db.order.findMany({ where: { status, ...(q && { OR: [{ orderNumber: { contains: q, mode: 'insensitive' } }, { customer: { phone: { contains: q } } }, { customer: { fullName: { contains: q, mode: 'insensitive' } } }] }) }, include: { customer: true }, orderBy: { createdAt: 'desc' }, take: 200 }))
})
app.get('/api/admin/orders/:id', async (req, res) => {
  const o = await db.order.findUnique({ where: { id: id(req) }, include: { customer: true, items: true, payments: true } })
  if (!o) throw fail(404, 'Order not found')
  res.json(o)
})
// cashCollected marks a delivered COD order as paid. Cancelling restores stock once.
app.patch('/api/admin/orders/:id/status', async (req, res) => {
  const { status, cashCollected } = z.object({ status: Status, cashCollected: z.boolean().optional() }).parse(req.body)
  if (cashCollected && status !== 'DELIVERED') throw fail(400, 'Cash can only be recorded on delivery')
  if (cashCollected && (await db.order.findUnique({ where: { id: id(req) }, select: { paymentMethod: true } }))?.paymentMethod !== 'COD') throw fail(400, 'Cash collection is only allowed for COD orders')
  const orderId = id(req)
  await db.$transaction(async (tx) => {
    const { count } = await tx.order.updateMany({ where: { id: orderId, status: { not: 'CANCELLED' }, paymentStatus: { not: 'PAID' } }, data: { status, ...(cashCollected && { paymentStatus: 'PAID' }) } })
    if (!count) throw fail(409, 'This order is missing, cancelled or already paid')
    if (cashCollected) await tx.payment.updateMany({ where: { orderId, provider: 'COD' }, data: { status: 'PAID' } })
    if (status === 'CANCELLED') for (const i of await tx.orderItem.findMany({ where: { orderId }, orderBy: { productId: 'asc' } }))
      await tx.product.update({ where: { id: i.productId }, data: { stockQuantity: { increment: i.quantity } } })
  })
  res.json({ ok: true })
})

// Confirm a manually verified InstaPay or wallet transfer.
app.patch('/api/admin/orders/:id/payment', async (req, res) => {
  const orderId = id(req)
  await db.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: orderId },
      select: { paymentMethod: true, paymentStatus: true, status: true }
    })
    if (!order) throw fail(404, 'Order not found')
    if (!['INSTAPAY', 'WALLET'].includes(order.paymentMethod)) throw fail(400, 'Only transfer payments can be confirmed here')
    if (order.status === 'CANCELLED' || order.paymentStatus === 'PAID') throw fail(409, 'This order is cancelled or already paid')

    const payment = await tx.payment.findFirst({
      where: { orderId, provider: order.paymentMethod, status: 'PENDING' }
    })
    if (!payment) throw fail(409, 'Pending payment record not found')

    const updated = await tx.order.updateMany({
      where: { id: orderId, status: { not: 'CANCELLED' }, paymentStatus: { not: 'PAID' } },
      data: { paymentStatus: 'PAID' }
    })
    if (!updated.count) throw fail(409, 'Order payment could not be confirmed')

    const paymentUpdated = await tx.payment.updateMany({
      where: { orderId, provider: order.paymentMethod, status: 'PENDING' },
      data: { status: 'PAID' }
    })
    if (!paymentUpdated.count) throw fail(409, 'Payment record could not be updated')
  })
  res.json({ ok: true })
})
const slug = z.string().regex(/^[a-z0-9-]{1,80}$/)
const url = z.string().max(500).regex(/^(https:\/\/|images\/)/)
const Product = z.object({
  name: text(2, 120), slug, description: text(1, 2000), price: z.number().int().positive(), compareAtPrice: z.number().int().positive().nullish(),
  categoryId: z.number().int().positive(), images: z.array(url).max(8), stockQuantity: z.number().int().min(0),
  isActive: z.boolean().optional(), featured: z.boolean().optional(), variantName: z.string().max(40).nullish(), variantOptions: z.array(text(1, 50)).max(20),
})
const Category = z.object({ name: text(2, 60), slug, description: z.string().max(500).optional(), image: url.nullish() })
app.get('/api/admin/products', async (req, res) => res.json(await db.product.findMany({ include: { category: true }, orderBy: { createdAt: 'desc' } })))
app.post('/api/admin/products', async (req, res) => res.status(201).json(await db.product.create({ data: Product.parse(req.body) })))
app.put('/api/admin/products/:id', async (req, res) => {
  // updatedAt stops an old form from overwriting stock changed by a newer order.
  const { updatedAt, ...data } = Product.extend({ updatedAt: z.coerce.date().optional() }).parse(req.body)
  res.json(await db.product.update({ where: { id: id(req), updatedAt }, data }))
})
// Soft delete keeps order history intact.
app.delete('/api/admin/products/:id', async (req, res) => { await db.product.update({ where: { id: id(req) }, data: { isActive: false } }); res.status(204).end() })
app.get('/api/admin/categories', async (req, res) => res.json(await db.category.findMany({ orderBy: { name: 'asc' } })))
app.post('/api/admin/categories', async (req, res) => res.status(201).json(await db.category.create({ data: Category.parse(req.body) })))
app.put('/api/admin/categories/:id', async (req, res) => res.json(await db.category.update({ where: { id: id(req) }, data: Category.parse(req.body) })))
app.delete('/api/admin/categories/:id', async (req, res) => { await db.category.delete({ where: { id: id(req) } }); res.status(204).end() })

app.use((req, res) => res.status(404).json({ error: 'Not found' }))
app.use((err, req, res, next) => {
  if (err instanceof z.ZodError) return res.status(400).json({ error: err.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') })
  const known = { P2002: [409, 'That name or slug already exists'], P2003: [409, 'This record is linked to other records'], P2025: [404, 'Not found, or changed since you opened it. Reload and try again.'] }[err.code]
  const [status, message] = known || [err.status || 500, err.status ? err.message : 'Something went wrong']
  if (status === 500) console.error(err)
  res.status(status).json({ error: message })
})
if (NODE_ENV !== 'test') app.listen(PORT, () => console.log(`API on http://localhost:${PORT}`))
