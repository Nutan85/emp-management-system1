import { amountInWords } from './format';

const esc = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const money = (value) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(
    Number(value) || 0,
  );

const pdfMoney = (value) =>
  `Rs. ${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Number(value) || 0)}`;

const day = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const generatedAt = () =>
  new Date().toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

function slipRows(slip) {
  const components = [
    ['Basic pay', slip?.basicPay, slip?.basicPay, null, false],
    ['House rent allowance', slip?.hra, slip?.hra, null, false],
    ['Other allowances', slip?.allowances, slip?.allowances, null, false],
    ['Overtime pay', slip?.overtimePay, slip?.overtimePay, null, false],
    ['Gross earnings', slip?.grossPay, slip?.grossPay, null, true],
    ['Attendance deduction', null, null, slip?.attendanceDeduction, false],
    ['Advance / loan recovery', null, null, slip?.advanceDeduction, false],
    ['Other deductions', null, null, slip?.otherDeduction, false],
    ['Total deductions', null, null, slip?.totalDeductions, true],
  ];
  return {
    components,
    tiles: [
      ['Total days', slip?.totalDaysInMonth ?? 0],
      ['Working days', slip?.totalWorkingDays ?? 0],
      ['Present', slip?.presentDays ?? 0],
      ['Paid leaves', slip?.paidLeaves ?? 0],
      ['Absent', slip?.absentDays ?? 0],
      ['Half day', slip?.halfDays ?? 0],
      ['Late marks', slip?.lateCount ?? 0],
      ['Late penalty', `${slip?.latePenaltyAbsentDays ?? 0} day`],
      ['Qualified overtime', `${slip?.overtimeHours ?? 0} h`],
      ['Per day rate', money(slip?.perDayRate)],
    ],
  };
}

function slipMeta(slip, employee) {
  return [
    ['Employee name', employee?.name || '—'],
    ['Employee code', employee?.employeeId || '—'],
    ['Designation', employee?.designation || '—'],
    ['Department', employee?.department || '—'],
    ['Branch', employee?.branch || '—'],
    ['Date of joining', day(employee?.joiningDate)],
    ['Salary template', employee?.salaryTemplate || '—'],
    ['Payment status', slip.paymentStatus || 'Pending'],
  ];
}

export function buildSalarySlipHtml({ slip, employee }) {
  if (!slip) return '';
  const { components, tiles } = slipRows(slip);
  const meta = slipMeta(slip, employee);
  const openingBalance = Number(slip.openingBalance ?? employee?.oldBalance ?? 0);
  const loanBalance = Number(employee?.loan || 0);
  const net = Number(slip.netPay || 0);
  const words = amountInWords(net);

  const componentRows = components
    .map(([label, actual, earned, deduction, subtotal]) => {
      const amount = earned ?? deduction ?? 0;
      return `<tr class="${subtotal ? 'subtotal' : ''}">
        <td>${esc(label)}</td>
        <td class="num">${actual == null ? '—' : money(actual)}</td>
        <td class="num">${earned == null ? '—' : money(earned)}</td>
        <td class="num">${deduction == null ? '—' : money(deduction)}</td>
        <td class="num strong">${money(amount)}</td>
      </tr>`;
    })
    .join('');

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>Salary Slip · ${esc(employee?.name || '')} · ${esc(slip.month || '')}</title>
<style>
  @page { size: A4; margin: 10mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: "Segoe UI", "Plus Jakarta Sans", Arial, sans-serif; color: #111827; background: #fff; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .sheet { max-width: 820px; margin: 0 auto; border: 1px solid #cbd5e1; }
  .head { display: flex; justify-content: space-between; gap: 18px; padding: 16px 20px; border-bottom: 1px solid #cbd5e1; }
  .head h1 { margin: 0; font-size: 17px; letter-spacing: -0.2px; }
  .head p { margin: 3px 0 0; font-size: 9.5px; color: #64748b; }
  .head .tag { margin-top: 5px; font-size: 7.5px; text-transform: uppercase; letter-spacing: 0.16em; color: #94a3b8; }
  .head .right { text-align: right; font-size: 9px; color: #64748b; }
  .head .right strong { display: block; font-size: 13px; color: #111827; letter-spacing: 0.08em; text-transform: uppercase; }
  .head .right b { display: block; margin-top: 3px; font-size: 11px; color: #334155; }
  .body { padding: 14px 20px 18px; }
  h2 { font-size: 8.5px; text-transform: uppercase; letter-spacing: 0.12em; color: #475569; margin: 14px 0 6px; }
  .meta { display: grid; grid-template-columns: repeat(4, 1fr); border-left: 1px solid #cbd5e1; border-top: 1px solid #cbd5e1; }
  .meta .cell { border-right: 1px solid #cbd5e1; border-bottom: 1px solid #cbd5e1; padding: 6px 8px; }
  .meta .cell span { display: block; font-size: 7px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: #64748b; }
  .meta .cell b { display: block; margin-top: 2px; font-size: 9.5px; font-weight: 600; color: #111827; }
  .tiles { display: grid; grid-template-columns: repeat(5, 1fr); border-left: 1px solid #cbd5e1; border-top: 1px solid #cbd5e1; }
  .tile { border-right: 1px solid #cbd5e1; border-bottom: 1px solid #cbd5e1; padding: 6px 8px; }
  .tile span { display: block; font-size: 7px; font-weight: 700; color: #64748b; text-transform: uppercase; letter-spacing: 0.04em; }
  .tile b { display: block; margin-top: 2px; font-size: 10.5px; color: #111827; }
  .note { margin: 6px 0 0; font-size: 7.5px; color: #64748b; }
  table { width: 100%; border-collapse: collapse; }
  .money th, .money td { border: 1px solid #cbd5e1; padding: 4.5px 7px; font-size: 8.8px; }
  .money th { background: #f1f5f9; text-align: left; font-size: 7.2px; text-transform: uppercase; letter-spacing: 0.05em; color: #475569; }
  .money td.num, .money th.num { text-align: right; font-variant-numeric: tabular-nums; }
  .money td.strong { font-weight: 600; }
  .money tr.subtotal td { background: #f8fafc; font-weight: 700; }
  .money tr.net td { background: #e2e8f0; font-weight: 700; font-size: 9.5px; }
  .summary { margin-top: 10px; display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
  .summary .box { border: 1px solid #cbd5e1; padding: 7px 9px; }
  .summary .box span { display: block; font-size: 7px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: #64748b; }
  .summary .box b { display: block; margin-top: 2px; font-size: 11px; color: #111827; }
  .words { margin-top: 9px; font-size: 8.5px; color: #334155; }
  .sign { margin-top: 34px; display: flex; justify-content: space-between; font-size: 8px; color: #64748b; }
  .sign div { width: 200px; border-top: 1px solid #94a3b8; padding-top: 5px; }
  .foot { margin-top: 20px; padding-top: 8px; border-top: 1px dashed #cbd5e1; font-size: 7.5px; color: #94a3b8; }
</style>
</head>
<body>
  <div class="sheet">
    <div class="head">
      <div>
        <h1>KP Industries</h1>
        <p>KP Technologies Pvt. Ltd. · Payroll department</p>
        <div class="tag">Monthly salary slip</div>
      </div>
      <div class="right">
        <strong>Salary Slip</strong>
        <b>${esc(slip.monthLabel || slip.month)}</b>
        <div>Generated ${esc(generatedAt())}</div>
      </div>
    </div>

    <div class="body">
      <h2>Employee details</h2>
      <div class="meta">
        ${meta.map(([label, value]) => `<div class="cell"><span>${esc(label)}</span><b>${esc(value)}</b></div>`).join('')}
      </div>

      <h2>Attendance summary · ${esc(slip.monthLabel || slip.month)}</h2>
      <div class="tiles">
        ${tiles.map(([label, value]) => `<div class="tile"><span>${esc(label)}</span><b>${esc(value)}</b></div>`).join('')}
      </div>
      <p class="note">Shift 09:30 AM–06:30 PM · late after 10:00 AM · every 2 late marks = 0.5 absent day · overtime only for at least 60 minutes after 06:30 PM with a reason.</p>

      <h2>Salary components</h2>
      <table class="money">
        <thead><tr><th>Components</th><th class="num">Actual Salary</th><th class="num">Earned Salary</th><th class="num">Deduction</th><th class="num">Amount</th></tr></thead>
        <tbody>
          ${componentRows}
          <tr class="net"><td colspan="4">Net payable salary</td><td class="num">${money(net)}</td></tr>
        </tbody>
      </table>

      <div class="summary">
        <div class="box"><span>Net payable</span><b>${money(net)}</b></div>
        <div class="box"><span>Payment status</span><b>${esc(slip.paymentStatus || 'Pending')}</b></div>
        <div class="box"><span>Opening balance</span><b>${money(openingBalance)}</b></div>
        <div class="box"><span>Loan balance</span><b>${money(loanBalance)}</b></div>
      </div>

      <p class="words">Amount in words: <b>${esc(words)}</b></p>

      <div class="sign">
        <div>Employee signature</div>
        <div>Authorised signatory · HR / Payroll</div>
      </div>

      <div class="foot">KP Industries · KP Technologies Pvt. Ltd. · Payroll department · Computer-generated salary slip · ${esc(slip.month || '')}</div>
    </div>
  </div>
</body>
</html>`;
}

export function printSalarySlipHtml(html) {
  if (!html) return;
  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
  document.body.appendChild(iframe);
  const doc = iframe.contentWindow.document;
  doc.open();
  doc.write(html);
  doc.close();
  setTimeout(() => {
    try {
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
    } finally {
      setTimeout(() => iframe.remove(), 1500);
    }
  }, 250);
}

const PDF_W = 595.28;
const PDF_H = 841.89;

const pdfSafe = (value) =>
  String(value ?? '')
    .replace(/₹/g, 'Rs.')
    .replace(/[^\x20-\x7E]/g, '?');

const pdfEscape = (value) =>
  pdfSafe(value).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

function textWidth(value, size, bold) {
  return pdfSafe(value).length * size * (bold ? 0.55 : 0.5);
}

function createPdfPage() {
  const commands = [];
  const fillRect = (x, top, width, height, [r, g, b]) => {
    commands.push(`q ${r} ${g} ${b} rg ${x} ${PDF_H - top - height} ${width} ${height} re f Q`);
  };
  const line = (x1, top1, x2, top2, color = [0.8, 0.84, 0.89], width = 0.5) => {
    commands.push(
      `q ${color.join(' ')} RG ${width} w ${x1} ${PDF_H - top1} m ${x2} ${PDF_H - top2} l S Q`,
    );
  };
  const text = (x, top, value, options = {}) => {
    const { size = 9, bold = false, color = [0.07, 0.1, 0.15], align = 'left', width = 0 } = options;
    let drawX = x;
    if (align === 'right' && width) drawX = x + width - textWidth(value, size, bold);
    if (align === 'center' && width) drawX = x + (width - textWidth(value, size, bold)) / 2;
    const baseline = PDF_H - top - size;
    commands.push(
      `BT ${color.join(' ')} rg /${bold ? 'F2' : 'F1'} ${size} Tf ${drawX} ${baseline} Td (${pdfEscape(value)}) Tj ET`,
    );
  };
  return { commands, fillRect, line, text };
}

function drawCell(page, x, top, width, height, label, value) {
  page.line(x, top, x + width, top);
  page.line(x, top + height, x + width, top + height);
  page.line(x, top, x, top + height);
  page.line(x + width, top, x + width, top + height);
  page.text(x + 6, top + 4, label.toUpperCase(), { size: 5.6, bold: true, color: [0.39, 0.45, 0.55] });
  page.text(x + 6, top + 12, value, { size: 8, bold: true });
}

function drawTable(page, x, top, width, columns, rows) {
  const headerHeight = 18;
  const rowHeight = 17;
  page.fillRect(x, top, width, headerHeight, [0.94, 0.96, 0.98]);
  let offset = x;
  columns.forEach((column) => {
    page.text(offset + 5, top + 5, column.label, {
      size: 5.8,
      bold: true,
      color: [0.3, 0.36, 0.44],
      align: column.align || 'left',
      width: column.width - 10,
    });
    offset += column.width;
  });
  rows.forEach((row, rowIndex) => {
    const rowTop = top + headerHeight + rowIndex * rowHeight;
    const isNet = rowIndex === rows.length - 1;
    if (isNet) page.fillRect(x, rowTop, width, rowHeight, [0.88, 0.91, 0.94]);
    page.line(x, rowTop + rowHeight, x + width, rowTop + rowHeight);
    let cellX = x;
    row.forEach((cell, cellIndex) => {
      const column = columns[cellIndex];
      page.text(cellX + 5, rowTop + 5, cell, {
        size: 7.4,
        bold: isNet,
        align: column.align || 'left',
        width: column.width - 10,
      });
      cellX += column.width;
    });
  });
  const totalHeight = headerHeight + rows.length * rowHeight;
  page.line(x, top, x, top + totalHeight);
  page.line(x + width, top, x + width, top + totalHeight);
  page.line(x, top, x + width, top);
  page.line(x, top + totalHeight, x + width, top + totalHeight);
}

function buildSalarySlipPdf({ slip, employee }) {
  const page = createPdfPage();
  const { components, tiles } = slipRows(slip);
  const openingBalance = Number(slip.openingBalance ?? employee?.oldBalance ?? 0);
  const loanBalance = Number(employee?.loan || 0);
  const net = Number(slip.netPay || 0);
  const left = 40;
  const contentWidth = PDF_W - 80;

  page.fillRect(0, 0, PDF_W, 82, [0.97, 0.98, 0.99]);
  page.line(left, 82, PDF_W - 40, 82, [0.75, 0.8, 0.85], 0.8);
  page.fillRect(left, 16, 36, 36, [0.88, 0.95, 0.94]);
  page.text(left + 8, 26, 'KP', { size: 13, bold: true, color: [0.05, 0.37, 0.34] });
  page.text(left + 48, 15, 'KP Industries', { size: 14, bold: true, color: [0.07, 0.1, 0.15] });
  page.text(left + 48, 34, 'KP Technologies Pvt. Ltd. · Payroll department', {
    size: 7.5,
    color: [0.39, 0.45, 0.55],
  });
  page.text(left + 48, 47, 'MONTHLY SALARY SLIP', {
    size: 6,
    bold: true,
    color: [0.45, 0.51, 0.58],
  });
  page.text(PDF_W - 200, 14, 'SALARY SLIP', {
    size: 14,
    bold: true,
    color: [0.07, 0.1, 0.15],
    align: 'right',
    width: 160,
  });
  page.text(PDF_W - 200, 34, slip.monthLabel || slip.month || '', {
    size: 9,
    bold: true,
    color: [0.2, 0.25, 0.33],
    align: 'right',
    width: 160,
  });
  page.text(PDF_W - 200, 49, `Generated ${generatedAt()}`, {
    size: 6.2,
    color: [0.45, 0.51, 0.58],
    align: 'right',
    width: 160,
  });

  page.text(left, 98, 'EMPLOYEE DETAILS', { size: 6.5, bold: true, color: [0.3, 0.36, 0.44] });
  const details = slipMeta(slip, employee);
  const detailWidth = (contentWidth - 6) / 2;
  details.forEach(([label, value], index) => {
    const x = left + (index % 2) * (detailWidth + 6);
    const top = 110 + Math.floor(index / 2) * 28;
    drawCell(page, x, top, detailWidth, 28, label, value);
  });

  page.text(left, 240, `ATTENDANCE SUMMARY · ${slip.monthLabel || slip.month || ''}`, {
    size: 6.5,
    bold: true,
    color: [0.3, 0.36, 0.44],
  });
  const tileWidth = (contentWidth - 24) / 5;
  tiles.forEach(([label, value], index) => {
    const x = left + (index % 5) * (tileWidth + 6);
    const top = 252 + Math.floor(index / 5) * 36;
    drawCell(page, x, top, tileWidth, 32, label, value);
  });
  page.text(left, 328, 'Shift 09:30 AM-06:30 PM · late after 10:00 AM · every 2 late marks = 0.5 absent day · overtime requires 60+ minutes after 06:30 PM with a reason.', {
    size: 5.8,
    color: [0.39, 0.45, 0.55],
  });

  page.text(left, 350, 'SALARY COMPONENTS', { size: 6.5, bold: true, color: [0.3, 0.36, 0.44] });
  const amountWidth = 58;
  const componentWidth = contentWidth - amountWidth * 4;
  const rows = components.map(([label, actual, earned, deduction]) => {
    const amount = earned ?? deduction ?? 0;
    return [
      label,
      actual == null ? '-' : pdfMoney(actual),
      earned == null ? '-' : pdfMoney(earned),
      deduction == null ? '-' : pdfMoney(deduction),
      pdfMoney(amount),
    ];
  });
  rows.push(['Net payable salary', '', '', '', pdfMoney(net)]);
  drawTable(
    page,
    left,
    364,
    contentWidth,
    [
      { label: 'Components', width: componentWidth },
      { label: 'Actual Salary', width: amountWidth, align: 'right' },
      { label: 'Earned Salary', width: amountWidth, align: 'right' },
      { label: 'Deduction', width: amountWidth, align: 'right' },
      { label: 'Amount', width: amountWidth, align: 'right' },
    ],
    rows,
  );

  const summaryTop = 574;
  const summaryWidth = (contentWidth - 18) / 4;
  [
    ['Net payable', pdfMoney(net)],
    ['Payment status', slip.paymentStatus || 'Pending'],
    ['Opening balance', pdfMoney(openingBalance)],
    ['Loan balance', pdfMoney(loanBalance)],
  ].forEach(([label, value], index) => {
    drawCell(page, left + index * (summaryWidth + 6), summaryTop, summaryWidth, 36, label, value);
  });

  page.text(left, 628, `Amount in words: ${amountInWords(net)}`, {
    size: 8,
    bold: true,
    color: [0.2, 0.25, 0.33],
  });

  page.line(left, 720, left + 180, 720, [0.58, 0.64, 0.71]);
  page.text(left, 725, 'Employee signature', { size: 7, color: [0.39, 0.45, 0.55] });
  page.line(PDF_W - 220, 720, PDF_W - 40, 720, [0.58, 0.64, 0.71]);
  page.text(PDF_W - 220, 725, 'Authorised signatory · HR / Payroll', {
    size: 7,
    color: [0.39, 0.45, 0.55],
  });

  page.line(left, 795, PDF_W - 40, 795, [0.8, 0.84, 0.89]);
  page.text(left, 802, 'KP Industries · KP Technologies Pvt. Ltd. · Payroll department · Computer-generated salary slip', {
    size: 6.2,
    color: [0.58, 0.65, 0.73],
  });
  page.text(PDF_W - 190, 802, slip.month || '', {
    size: 6.2,
    color: [0.58, 0.65, 0.73],
    align: 'right',
    width: 150,
  });

  const stream = page.commands.join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PDF_W} ${PDF_H}] /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> /Contents 4 0 R >>`,
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [];
  objects.forEach((body, index) => {
    offsets.push(pdf.length);
    pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefStart = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.forEach((offset) => {
    pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
  });
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;
  return pdf;
}

export function downloadSalarySlipPdf({ slip, employee }) {
  if (!slip) return;
  const pdf = buildSalarySlipPdf({ slip, employee });
  const blob = new Blob([pdf], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const code = String(employee?.employeeId || 'employee').replace(/[^a-z0-9-]/gi, '');
  link.href = url;
  link.download = `Salary-Slip-${code}-${slip.month || 'month'}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}
