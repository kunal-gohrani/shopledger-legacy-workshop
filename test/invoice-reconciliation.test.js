const test = require('node:test');
const assert = require('node:assert/strict');

const invoice = require('../lib/invoice');
const reports = require('../lib/reports');

// The original invoice calculated 18% GST (₹183.60), a ₹120.36 discount, and a ₹1,083.24 total.
test('printed SAVE10 invoice and GST Audit agree with the billed amounts for #1002', () => {
  const order = {
    id: 1002,
    customer: 'Anil Kulkarni',
    coupon: 'SAVE10',
    items: [
      { name: 'Rice', hsn: '1006', price: 640, qty: 1 },
      { name: 'Oil', hsn: '1512', price: 190, qty: 2 }
    ],
    subtotal: 1020, discount: 102, tax: 45.90, total: 963.90
  };

  const figures = invoice.computeInvoiceFigures(order);
  assert.equal(figures.total, 963.90);
  assert.equal(figures.tax, 45.90);

  const html = invoice.render(order);
  assert.match(html, /5%<\/td><td class="r">₹28\.80/);
  assert.match(html, /5%<\/td><td class="r">₹17\.10/);
  assert.match(html, /CGST<\/td><td class="r">₹22\.95/);
  assert.match(html, /SGST<\/td><td class="r">₹22\.95/);
  assert.match(html, /Invoice Total<\/td><td class="r">₹963\.90/);
  assert.doesNotMatch(html, /Accountant Reconciliation Notice/);
  assert.equal(reports.getGstReconciliation({ orders: [order] }).mismatchCount, 0);
});

test('invoice apportions the capped ₹150 discount across mixed GST slabs', () => {
  const order = {
    id: 1004,
    coupon: 'SAVE10',
    items: [
      { name: 'Rice', hsn: '1006', price: 1000, qty: 1 },
      { name: 'Ghee', hsn: '0405', price: 1240, qty: 1 }
    ]
  };

  const figures = invoice.computeInvoiceFigures(order);
  assert.equal(figures.discount, 150);
  assert.deepEqual(figures.rows.map(row => [row.gstPercent, row.lineTax]), [[5, 46.65], [12, 138.84]]);
  assert.equal(figures.tax, 185.49);
  assert.equal(figures.cgst, 92.75);
  assert.equal(figures.sgst, 92.74);
  assert.equal(figures.total, 2275.49);
  assert.match(invoice.render(order), /The Order Ledger has no recorded total/);
});

test('invoice and GST Audit flag an actual discrepancy with stored ledger totals', () => {
  const order = {
    items: [
      { name: 'Ghee', hsn: '0405', price: 100, qty: 1 },
      { name: 'Tea', hsn: '0902', price: 100, qty: 1 }
    ],
    subtotal: 200, discount: 0, tax: 36, total: 236
  };

  const figures = invoice.computeInvoiceFigures(order);
  assert.deepEqual(figures.rows.map(row => row.lineTax), [12, 18]);
  assert.equal(figures.tax, 30);
  assert.equal(figures.total, 230);
  assert.match(invoice.render(order), /Accountant Reconciliation Notice/);
  assert.equal(reports.getGstReconciliation({ orders: [order] }).mismatchCount, 1);
});
