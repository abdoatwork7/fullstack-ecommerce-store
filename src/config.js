export const STORE = {
  name: 'Your Store',          // store name
  logo: '',                    // e.g. 'logo.png' placed in /public; empty = text logo
  whatsapp: '',                // country code + number, digits only. Required for checkout.
  email: '',                   // shown on Contact page when set
  currency: 'EGP',
  announcement: 'Cash on delivery available',
  payments: {
    cod: { enabled: true },
    instapay: { enabled: false, address: '', accountName: '' },
    wallet: { enabled: false, provider: '', number: '' },
    cards: { enabled: false, provider: '' },
  },
  social: { Instagram: '', Facebook: '', TikTok: '' }, // full URLs
}
export const money = (n) => `${n.toLocaleString('en-US')} ${STORE.currency}`
