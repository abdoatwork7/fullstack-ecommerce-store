import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { execSync } from 'node:child_process'
import bcrypt from 'bcryptjs'

// Safety: the tests write data, so they only run against a database named *test*.
if (!/\/[^/?]*test[^/?]*(\?|$)/.test(process.env.DATABASE_URL || '')) throw new Error('DATABASE_URL must point to a test database')
Object.assign(process.env, { NODE_ENV: 'test', SHIPPING_FEE: '25' })
const tag = 't' + Date.now(), password = 'test-password-123'
let db, server, base, cookie, product

const call = async (path, method = 'GET', body, auth = cookie) => {
  const res = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(auth && { Cookie: auth }) }, body: body && JSON.stringify(body) })
  return { status: res.status, body: res.status === 204 ? null : await res.json(), cookie: res.headers.get('set-cookie') }
}
const order = (quantity, extra) => call('/api/orders', 'POST', { fullName: 'Test Person', phone: '01000000000', address: '1 Test Street, Test Area', city: 'Cairo', items: [{ productId: product.id, quantity, price: 1 }], ...extra })
const stock = async () => (await db.product.findUnique({ where: { id: product.id } })).stockQuantity

before(async () => {
  execSync('npx prisma db push --skip-generate', { stdio: 'inherit' })
  const mod = await import('../src/server.js'); db = mod.db
  await db.adminUser.create({ data: { username: tag, passwordHash: await bcrypt.hash(password, 10) } })
  server = mod.app.listen(0); base = `http://localhost:${server.address().port}`
})
after(async () => { server?.close(); await db?.$disconnect() })

test('authentication', async () => {
  assert.deepEqual((await call('/api/store-settings')).body, { shippingFee: 25 })
  assert.equal((await call('/api/admin/dashboard')).status, 401)
  assert.equal((await call('/api/admin/login', 'POST', { username: tag, password: 'wrong' })).status, 401)
  const res = await call('/api/admin/login', 'POST', { username: tag, password })
  assert.equal(res.status, 200); assert.match(res.cookie, /HttpOnly/i)
  cookie = res.cookie.split(';')[0]
})
test('product create, update, read', async () => {
  const category = (await call('/api/admin/categories', 'POST', { name: tag, slug: tag })).body
  const data = { name: tag, slug: tag, description: 'x', price: 100, categoryId: category.id, images: [], stockQuantity: 5, variantOptions: [] }
  const made = await call('/api/admin/products', 'POST', data)
  assert.equal(made.status, 201); product = made.body
  assert.equal((await call('/api/admin/products/' + product.id, 'PUT', { ...data, price: 150 })).status, 200)
  assert.equal((await call('/api/products/' + tag)).body.price, 150)
  assert.equal((await call('/api/admin/products/' + product.id, 'PUT', { ...data, updatedAt: product.updatedAt })).status, 404, 'stale edit is rejected')
})
test('invalid order and insufficient stock change nothing', async () => {
  assert.equal((await order(1, { phone: 'abc' })).status, 400)
  assert.equal((await order(6)).status, 409)
  assert.equal(await stock(), 5)
})
test('order uses server price; cancel restores stock once', async () => {
  const res = await order(2)
  assert.equal(res.status, 201); assert.equal(res.body.total, 325); assert.equal(await stock(), 3)
  const { id } = await db.order.findUnique({ where: { orderNumber: res.body.orderNumber } })
  const cancel = () => call(`/api/admin/orders/${id}/status`, 'PATCH', { status: 'CANCELLED' })
  assert.equal((await cancel()).status, 200); assert.equal((await cancel()).status, 409)
  assert.equal(await stock(), 5)
})
test('paid order is locked', async () => {
  const { orderNumber } = (await order(1)).body
  const { id } = await db.order.findUnique({ where: { orderNumber } })
  const set = (body) => call(`/api/admin/orders/${id}/status`, 'PATCH', body)
  assert.equal((await set({ status: 'DELIVERED', cashCollected: true })).status, 200)
  assert.equal((await set({ status: 'CANCELLED' })).status, 409)
})

test('InstaPay order stays pending and rejects cash collection', async () => {
  const res = await order(1, { paymentMethod: 'INSTAPAY' })
  assert.equal(res.status, 201)

  const saved = await db.order.findUnique({
    where: { orderNumber: res.body.orderNumber },
    include: { payments: true },
  })
  assert.equal(saved.paymentMethod, 'INSTAPAY')
  assert.equal(saved.paymentStatus, 'PENDING')
  assert.equal(saved.payments[0].status, 'PENDING')

  const set = (body) => call(`/api/admin/orders/${saved.id}/status`, 'PATCH', body)
  assert.equal((await set({ status: 'DELIVERED' })).status, 200)
  assert.equal((await set({ status: 'DELIVERED', cashCollected: true })).status, 400)

  const after = await db.order.findUnique({ where: { id: saved.id } })
  assert.equal(after.paymentStatus, 'PENDING')
})

test('Wallet order stays pending and rejects cash collection', async () => {
  const res = await order(1, { paymentMethod: 'WALLET' })
  assert.equal(res.status, 201)

  const saved = await db.order.findUnique({
    where: { orderNumber: res.body.orderNumber },
    include: { payments: true },
  })
  assert.equal(saved.paymentMethod, 'WALLET')
  assert.equal(saved.paymentStatus, 'PENDING')
  assert.equal(saved.payments[0].status, 'PENDING')

  const set = (body) => call(`/api/admin/orders/${saved.id}/status`, 'PATCH', body)
  assert.equal((await set({ status: 'DELIVERED' })).status, 200)
  assert.equal((await set({ status: 'DELIVERED', cashCollected: true })).status, 400)

  const after = await db.order.findUnique({ where: { id: saved.id } })
  assert.equal(after.paymentStatus, 'PENDING')
})

// Transfer confirmation updates both order and payment records.
test('admin confirms verified InstaPay and Wallet transfers', async () => {
  for (const method of ['INSTAPAY', 'WALLET']) {
    const res = await order(1, { paymentMethod: method })
    assert.equal(res.status, 201)

    const saved = await db.order.findUnique({
      where: { orderNumber: res.body.orderNumber },
      include: { payments: true },
    })

    const confirm = await call(`/api/admin/orders/${saved.id}/payment`, 'PATCH', {})
    assert.equal(confirm.status, 200)

    const updated = await db.order.findUnique({
      where: { id: saved.id },
      include: { payments: true },
    })
    assert.equal(updated.paymentStatus, 'PAID')
    assert.equal(updated.payments[0].status, 'PAID')
  }
})

test('transfer confirmation rejects COD and cancelled orders', async () => {
  await db.product.update({ where: { id: product.id }, data: { stockQuantity: 10 } })
  const cod = (await order(1)).body
  const codOrder = await db.order.findUnique({ where: { orderNumber: cod.orderNumber } })
  assert.equal((await call(`/api/admin/orders/${codOrder.id}/payment`, 'PATCH', {})).status, 400)

  const transfer = (await order(1, { paymentMethod: 'INSTAPAY' })).body
  const transferOrder = await db.order.findUnique({ where: { orderNumber: transfer.orderNumber } })
  assert.equal((await call(`/api/admin/orders/${transferOrder.id}/status`, 'PATCH', { status: 'CANCELLED' })).status, 200)
  assert.equal((await call(`/api/admin/orders/${transferOrder.id}/payment`, 'PATCH', {})).status, 409)
})