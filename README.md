# Store

Free React + Vite + Tailwind store with an Express + PostgreSQL backend (cash on delivery).

## Run on Windows (CMD)
Install Node.js 20.6+ and PostgreSQL, then from the project folder:

    cd backend
    copy .env.example .env
    notepad .env
    npm install
    npx prisma migrate dev --name init
    npm run seed
    npm run dev

In a second CMD window, from the project folder:

    npm install
    npm run dev

Migrate creates the database and the migration files; commit them.

## Admin dashboard
With both servers running, open http://localhost:5173/#/admin and sign in with ADMIN_USERNAME / ADMIN_PASSWORD
from backend/.env. To change the password, edit .env and run `npm run seed` again.
Paid and cancelled orders are locked. Store settings are read only.

## Tests (CMD)
Create an empty database named store_test, then:

    cd backend
    copy .env.test.example .env.test
    notepad .env.test
    npm install
    npx prisma generate
    npm test

    npx prisma validate

For the frontend build, run `npm run build` in the project folder.

## API
Public: GET /api/products (?q, ?category=slug), GET /api/products/:slug, GET /api/categories,
POST /api/orders {fullName, phone, address, city, email?, notes?, items:[{productId, quantity, variant?}]},
GET /api/orders/track/:orderNumber

Admin (cookie): POST /api/admin/login, /logout; GET /dashboard, /orders (?status, ?q), /orders/:id;
PATCH /orders/:id/status {status, cashCollected?}; GET, POST /products; PUT, DELETE /products/:id;
GET, POST /categories; PUT, DELETE /categories/:id (all under /api/admin).

## Configuration
Store name, WhatsApp number and links: src/config.js. Delivery fee: SHIPPING_FEE in backend/.env.
Prices are whole EGP. Stock is per product, not per variant.

## Going live
`npm run dev` is for local use. A live site needs HTTPS, NODE_ENV=production and /api routed to the backend.
If the API sits behind a proxy, set Express "trust proxy" so rate limits apply per visitor.

## Not built yet
Image uploads, editable settings, payment service and webhook (only the Payment table exists).
