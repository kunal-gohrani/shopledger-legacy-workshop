const test = require('node:test');
const assert = require('node:assert/strict');

const pricing = require('../lib/pricing');
const invoice = require('../lib/invoice');

// Characterize checkout and its invoice calculations.
test('CURRENT BEHAVIOUR: checkout uses the HSN slab and taxes the discounted line', () => {
  const items = [{ id: 1, name: 'Rice', hsn: '1006', price: 100, qty: 1 }];
  const totals = pricing.computeTotals(items, 'WELCOME');

  assert.deepEqual({ subtotal: totals.subtotal, discount: totals.discount, tax: totals.tax, total: totals.total }, {
    subtotal: 100,
    discount: 5,
    tax: 4.75,
    total: 99.75
  });
  assert.equal(totals.lines[0].gstPercent, 5);
});

test('invoice uses HSN slab when line has no gstRate', () => {
  const order = { items: [{ id: 1, name: 'Rice', hsn: '1006', price: 100, qty: 1 }] };
  const figures = invoice.computeInvoiceFigures(order);

  assert.equal(figures.rows[0].gstPercent, 5);
  assert.equal(figures.tax, 5);
  assert.equal(figures.total, 105);
});

test('invoice applies checkout coupon cap before tax', () => {
  const order = {
    coupon: 'SAVE10',
    items: [{ name: 'Rice', hsn: '1006', gstRate: 5, price: 2000, qty: 1 }]
  };
  const checkout = pricing.computeTotals(order.items, order.coupon);
  const invoiceFigures = invoice.computeInvoiceFigures(order);

  assert.equal(checkout.discount, 150);
  assert.equal(checkout.total, 1942.5);
  assert.equal(invoiceFigures.discount, 150);
  assert.equal(invoiceFigures.total, 1942.5);
});

test('invoice excludes inactive coupon below minimum', () => {
  const order = {
    coupon: 'DIWALI20',
    items: [{ name: 'Rice', hsn: '1006', gstRate: 5, price: 100, qty: 1 }]
  };
  const checkout = pricing.computeTotals(order.items, order.coupon);
  const invoiceFigures = invoice.computeInvoiceFigures(order);

  assert.equal(checkout.discount, 0);
  assert.equal(invoiceFigures.discount, 0);
  assert.equal(invoiceFigures.total, 105);
  assert.match(invoice.render(order), /Promo Applied:<\/strong><br>None/);
});

test('invoice calculates the billed totals for a historical order', () => {
  const order = {
    items: [{ name: 'Rice', hsn: '1006', price: 100, qty: 1 }],
    subtotal: 100, discount: 5, tax: 4.75, total: 99.75, coupon: 'WELCOME'
  };
  const figures = invoice.computeInvoiceFigures(order);
  assert.equal(figures.rows[0].lineTax, 4.75);
  assert.equal(figures.tax, 4.75);
  assert.equal(figures.total, 99.75);
});
