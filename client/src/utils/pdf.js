/**
 * Builds a PDF report in the browser with jsPDF + autotable (loaded on demand,
 * so it does not weigh down the main bundle). jsPDF's built-in fonts have no
 * ₹ glyph, so amounts are written with the ISO-style prefix "Rs." / currency code.
 */
const plain = (value, currency) => {
  const n = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value ?? '0');
  return `${currency === 'INR' ? 'Rs.' : currency} ${n}`;
};

export async function buildReportPdf({ summary, rows, user, title }) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const currency = user.currency || 'INR';
  const m = (v) => plain(v, currency);
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();

  doc.setFillColor(37, 99, 235);
  doc.rect(0, 0, W, 70, 'F');
  doc.setTextColor(255);
  doc.setFontSize(18); doc.setFont('helvetica', 'bold');
  doc.text(title, 40, 32);
  doc.setFontSize(10); doc.setFont('helvetica', 'normal');
  doc.text(`${user.name}  ·  ${summary.range.from} to ${summary.range.to}  ·  generated ${new Date().toLocaleString('en-IN')}`, 40, 52);

  doc.setTextColor(15, 23, 42);
  const t = summary.totals;
  autoTable(doc, {
    startY: 90,
    head: [['Income', 'Expenses', 'Net savings', 'Savings rate', 'Transactions']],
    body: [[m(t.income), m(t.expense), m(t.net), t.savings_rate !== null ? `${t.savings_rate}%` : '-', String(t.count)]],
    theme: 'grid', headStyles: { fillColor: [20, 184, 166] }, styles: { fontSize: 10, halign: 'center' },
  });

  const section = (heading, head, body) => {
    if (!body.length) return;
    let y = doc.lastAutoTable.finalY + 26;
    if (y > doc.internal.pageSize.getHeight() - 80) { doc.addPage(); y = 50; }
    doc.setFontSize(12); doc.setFont('helvetica', 'bold'); doc.text(heading, 40, y);
    autoTable(doc, { startY: y + 8, head: [head], body, theme: 'striped', headStyles: { fillColor: [37, 99, 235] }, styles: { fontSize: 9 },
      columnStyles: { [head.length - 1]: { halign: 'right' } } });
  };

  section('Expenses by category', ['Category', 'Transactions', 'Share', 'Amount'],
    summary.expense_by_category.map((c) => [c.name, String(c.count), `${c.percent}%`, m(c.total)]));
  section('Income by category', ['Category', 'Transactions', 'Share', 'Amount'],
    summary.income_by_category.map((c) => [c.name, String(c.count), `${c.percent}%`, m(c.total)]));
  section('Accounts', ['Account', 'Money in', 'Money out', 'Net'],
    summary.by_account.map((a) => [a.name, m(a.money_in), m(a.money_out), m(a.net)]));
  section('All transactions', ['Date', 'Type', 'Description', 'Category / account', 'Amount'],
    rows.map((r) => [r.txn_date, r.type, r.description, r.type === 'transfer' ? `${r.account} -> ${r.to_account}` : `${r.category || '-'} / ${r.account}`,
      `${r.type === 'expense' ? '-' : r.type === 'income' ? '+' : ''}${m(r.amount)}`]));

  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFontSize(8); doc.setTextColor(100);
    doc.text('Personal Finance Tracker · Informational only. Not financial advice.', 40, doc.internal.pageSize.getHeight() - 20);
    doc.text(`Page ${i} of ${pages}`, W - 80, doc.internal.pageSize.getHeight() - 20);
  }
  doc.save(`finance-report_${summary.range.from}_to_${summary.range.to}.pdf`);
}
