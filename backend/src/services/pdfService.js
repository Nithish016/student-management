import PDFDocument from 'pdfkit';

const COLLEGE_NAME = 'EduManage Institute of Technology & Management';

const createBrandedDocument = (filename, { layout = 'portrait', margin = 42 } = {}, res) => {
  const doc = new PDFDocument({ size: 'A4', layout, margin, bufferPages: true });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  doc.pipe(res);
  return doc;
};

const drawHeaderBanner = (doc, { title, subtitle, generatedAt = new Date() }) => {
  const width = doc.page.width;
  const margin = doc.page.margins.left;

  doc.save();
  doc.rect(0, 0, width, 92).fill('#0f172a');

  // College crest / logo placeholder
  doc.roundedRect(margin, 20, 46, 46, 8).fill('#4338ca');
  doc
    .fillColor('#ffffff')
    .font('Helvetica-Bold')
    .fontSize(15)
    .text('EM', margin, 36, { width: 46, align: 'center' });

  doc
    .fillColor('#94a3b8')
    .font('Helvetica-Bold')
    .fontSize(8)
    .text(COLLEGE_NAME.toUpperCase(), margin + 58, 20, { width: width - margin * 2 - 170 });

  doc
    .fillColor('#ffffff')
    .font('Helvetica-Bold')
    .fontSize(17)
    .text(title, margin + 58, 33, { width: width - margin * 2 - 170 });

  doc
    .fillColor('#c7d2fe')
    .font('Helvetica')
    .fontSize(9.5)
    .text(subtitle || 'Official Academic & Institutional Report', margin + 58, 56, {
      width: width - margin * 2 - 170,
    });

  doc
    .fillColor('#cbd5e1')
    .font('Helvetica')
    .fontSize(8.5)
    .text(
      `Generated:\n${generatedAt.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
      })}`,
      width - margin - 115,
      26,
      { width: 115, align: 'right' }
    );

  doc.restore();
  doc.y = 110;
};

const drawInfoBox = (doc, items = []) => {
  if (!items.length) return;
  const margin = doc.page.margins.left;
  const contentWidth = doc.page.width - margin * 2;
  const cols = 2;
  const rowCount = Math.ceil(items.length / cols);
  const boxHeight = rowCount * 22 + 16;

  if (doc.y + boxHeight > doc.page.height - 65) {
    doc.addPage();
  }

  const startY = doc.y;
  doc.save();
  doc.roundedRect(margin, startY, contentWidth, boxHeight, 6).fillAndStroke('#f8fafc', '#e2e8f0');

  const colW = (contentWidth - 24) / cols;
  items.forEach((item, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x = margin + 12 + col * colW;
    const y = startY + 10 + row * 22;
    doc.fillColor('#64748b').font('Helvetica').fontSize(8.5).text(`${item.label}:`, x, y, {
      width: colW * 0.42,
      lineBreak: false,
      ellipsis: true,
    });
    doc
      .fillColor('#0f172a')
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .text(String(item.value ?? '—'), x + colW * 0.43, y, {
        width: colW * 0.55,
        lineBreak: false,
        ellipsis: true,
      });
  });

  doc.restore();
  doc.y = startY + boxHeight + 14;
};

const drawKpiRow = (doc, kpis = []) => {
  if (!kpis.length) return;
  const margin = doc.page.margins.left;
  const contentWidth = doc.page.width - margin * 2;
  const gap = 8;
  const cardWidth = (contentWidth - gap * (kpis.length - 1)) / kpis.length;
  const cardHeight = 46;

  if (doc.y + cardHeight > doc.page.height - 65) {
    doc.addPage();
  }

  const y = doc.y;
  kpis.forEach((kpi, i) => {
    const x = margin + i * (cardWidth + gap);
    doc.save();
    doc.roundedRect(x, y, cardWidth, cardHeight, 6).fillAndStroke('#ffffff', '#cbd5e1');
    doc.fillColor('#64748b').font('Helvetica').fontSize(8).text(kpi.label.toUpperCase(), x + 10, y + 8, {
      width: cardWidth - 20,
      lineBreak: false,
    });
    doc.fillColor('#1e3a8a').font('Helvetica-Bold').fontSize(13).text(String(kpi.value), x + 10, y + 22, {
      width: cardWidth - 20,
      lineBreak: false,
    });
    doc.restore();
  });

  doc.y = y + cardHeight + 14;
};

const drawTable = (doc, { columns = [], rows = [], emptyMessage = 'No records found in database.' }) => {
  const margin = doc.page.margins.left;
  const contentWidth = doc.page.width - margin * 2;

  const totalSpec = columns.reduce((acc, c) => acc + (c.width || 1), 0);
  const colWidths = columns.map((c) => ((c.width || 1) / totalSpec) * contentWidth);

  const renderHeader = () => {
    const y = doc.y;
    doc.save();
    doc.rect(margin, y, contentWidth, 22).fill('#1e3a8a');
    let cx = margin;
    columns.forEach((col, i) => {
      doc
        .fillColor('#ffffff')
        .font('Helvetica-Bold')
        .fontSize(8.5)
        .text(col.label, cx + 6, y + 7, {
          width: colWidths[i] - 12,
          align: col.align || 'left',
          lineBreak: false,
          ellipsis: true,
        });
      cx += colWidths[i];
    });
    doc.restore();
    doc.y = y + 22;
  };

  if (doc.y + 44 > doc.page.height - 60) {
    doc.addPage();
  }
  renderHeader();

  if (!rows.length) {
    const y = doc.y;
    doc.save();
    doc.rect(margin, y, contentWidth, 28).fillAndStroke('#f8fafc', '#e2e8f0');
    doc
      .fillColor('#64748b')
      .font('Helvetica')
      .fontSize(9.5)
      .text(emptyMessage, margin, y + 9, { width: contentWidth, align: 'center' });
    doc.restore();
    doc.y = y + 34;
    return;
  }

  rows.forEach((row, rowIndex) => {
    const rowHeight = 22;
    if (doc.y + rowHeight > doc.page.height - 56) {
      doc.addPage();
      renderHeader();
    }
    const y = doc.y;
    doc.save();
    doc
      .rect(margin, y, contentWidth, rowHeight)
      .fillAndStroke(rowIndex % 2 === 0 ? '#ffffff' : '#f8fafc', '#e2e8f0');

    let cx = margin;
    columns.forEach((col, i) => {
      const val = typeof col.accessor === 'function' ? col.accessor(row) : row[col.key];
      doc
        .fillColor('#0f172a')
        .font(col.bold ? 'Helvetica-Bold' : 'Helvetica')
        .fontSize(8.5)
        .text(String(val ?? '—'), cx + 6, y + 7, {
          width: colWidths[i] - 12,
          align: col.align || 'left',
          lineBreak: false,
          ellipsis: true,
        });
      cx += colWidths[i];
    });
    doc.restore();
    doc.y = y + rowHeight;
  });
  doc.y += 10;
};

const finalizeWithPageFooters = (doc, generatedAt = new Date()) => {
  const range = doc.bufferedPageRange();
  const totalPages = range.count;
  const dateLabel = generatedAt.toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });

  for (let i = 0; i < totalPages; i += 1) {
    doc.switchToPage(i);
    const margin = doc.page.margins.left;
    const width = doc.page.width - margin * 2;
    const footerY = doc.page.height - 34;

    doc.save();
    doc
      .moveTo(margin, footerY - 6)
      .lineTo(margin + width, footerY - 6)
      .strokeColor('#cbd5e1')
      .lineWidth(0.75)
      .stroke();
    doc
      .fillColor('#64748b')
      .font('Helvetica')
      .fontSize(8)
      .text(`EduManage College ERP • Generated ${dateLabel}`, margin, footerY, {
        width: width * 0.7,
        lineBreak: false,
      });
    doc
      .fillColor('#475569')
      .font('Helvetica-Bold')
      .fontSize(8)
      .text(`Page ${i + 1} of ${totalPages}`, margin, footerY, {
        width,
        align: 'right',
        lineBreak: false,
      });
    doc.restore();
  }

  doc.end();
};

export const streamTabularReportPdf = (
  { filename, title, subtitle, infoItems = [], kpis = [], columns = [], rows = [], emptyMessage, layout = 'portrait' },
  res
) => {
  const generatedAt = new Date();
  const doc = createBrandedDocument(filename || 'edumanage-report.pdf', { layout }, res);
  drawHeaderBanner(doc, { title, subtitle, generatedAt });
  drawInfoBox(doc, infoItems);
  drawKpiRow(doc, kpis);
  drawTable(doc, { columns, rows, emptyMessage });
  finalizeWithPageFooters(doc, generatedAt);
};

// Existing domain exports (preserved & upgraded with branded headers + page numbering)
export const streamFeeReceiptPdf = (receipt, res) => {
  const generatedAt = new Date();
  const doc = createBrandedDocument(`${receipt.receiptNumber || 'receipt'}.pdf`, {}, res);
  drawHeaderBanner(doc, {
    title: 'Official Fee Payment Receipt',
    subtitle: `Receipt #${receipt.receiptNumber} • Invoice #${receipt.invoiceNumber}`,
    generatedAt,
  });

  drawInfoBox(doc, [
    { label: 'Student Name', value: receipt.student.name },
    { label: 'Student ID', value: receipt.student.studentId },
    { label: 'Email', value: receipt.student.email },
    { label: 'Department', value: receipt.student.department || '—' },
    { label: 'Course', value: `${receipt.student.course} (Sem ${receipt.semester})` },
    { label: 'Invoice Status', value: receipt.invoiceStatus },
  ]);

  drawKpiRow(doc, [
    { label: 'Amount Paid', value: `$${Number(receipt.payment.amount).toFixed(2)}` },
    { label: 'Invoice Total', value: `$${Number(receipt.invoiceTotal).toFixed(2)}` },
    { label: 'Paid to Date', value: `$${Number(receipt.invoicePaidTotal).toFixed(2)}` },
    { label: 'Balance Due', value: `$${Number(receipt.invoiceRemainingBalance).toFixed(2)}` },
  ]);

  drawTable(doc, {
    columns: [
      { label: 'Fee Category', key: 'category', width: 2 },
      { label: 'Payment Date', key: 'date', width: 1.5 },
      { label: 'Method', key: 'method', width: 1.4 },
      { label: 'Reference / Txn ID', key: 'txn', width: 2 },
      { label: 'Recorded By', key: 'recordedBy', width: 1.6 },
    ],
    rows: [
      {
        category: `${receipt.feeType} (${receipt.academicYear})`,
        date: new Date(receipt.payment.paymentDate).toLocaleDateString('en-US'),
        method: receipt.payment.method,
        txn: receipt.payment.transactionId || '—',
        recordedBy: receipt.payment.recordedBy,
      },
    ],
  });

  finalizeWithPageFooters(doc, generatedAt);
};

export const streamAttendanceReportPdf = ({ title, periodLabel, rows = [] }, res) => {
  const avgPct =
    rows.length > 0
      ? `${(rows.reduce((acc, r) => acc + Number(r.percentage || 0), 0) / rows.length).toFixed(1)}%`
      : '0%';
  const below75 = rows.filter((r) => Number(r.percentage) < 75).length;

  streamTabularReportPdf(
    {
      filename: 'edumanage-attendance-report.pdf',
      title: title || 'Attendance Compliance Report',
      subtitle: periodLabel || 'Institutional Attendance Summary',
      kpis: [
        { label: 'Total Students', value: rows.length },
        { label: 'Average Rate', value: avgPct },
        { label: 'Below 75%', value: below75 },
      ],
      columns: [
        { label: 'Student ID', key: 'studentId', width: 1.4, bold: true },
        { label: 'Student Name', key: 'name', width: 2.3 },
        { label: 'Sem/Sec', accessor: (r) => `${r.semester || '-'} / ${r.section || 'A'}`, width: 1 },
        { label: 'Present', key: 'present', width: 0.9, align: 'right' },
        { label: 'Late', key: 'late', width: 0.8, align: 'right' },
        { label: 'Absent', key: 'absent', width: 0.9, align: 'right' },
        { label: 'Total', key: 'total', width: 0.8, align: 'right' },
        { label: 'Rate %', accessor: (r) => `${r.percentage}%`, width: 1, align: 'right', bold: true },
      ],
      rows,
      emptyMessage: 'No attendance records found for the selected filter criteria.',
    },
    res
  );
};

export const streamAcademicReportPdf = (report, res) => {
  streamTabularReportPdf(
    {
      filename: `academic-report-${report.student.studentId}.pdf`,
      title: 'Individual Academic Performance Report',
      subtitle: `${report.student.name} (${report.student.studentId})`,
      infoItems: [
        { label: 'Student Name', value: report.student.name },
        { label: 'Student ID', value: report.student.studentId },
        { label: 'Department', value: report.student.department || '—' },
        { label: 'Course', value: report.student.course || '—' },
        { label: 'Semester / Section', value: `Semester ${report.student.semester} • Sec ${report.student.section || 'A'}` },
        { label: 'Email', value: report.student.email || '—' },
      ],
      kpis: [
        { label: 'Cumulative GPA', value: `${report.summary.gpa} / 10` },
        { label: 'Average Score', value: `${report.summary.averagePercentage}%` },
        { label: 'Pass Rate', value: `${report.summary.passRate}%` },
        { label: 'Exams Evaluated', value: report.summary.totalExams ?? report.marks.length },
      ],
      columns: [
        { label: 'Examination', key: 'examTitle', width: 2.1, bold: true },
        { label: 'Subject', accessor: (m) => `${m.subjectCode} - ${m.subjectName}`, width: 2.2 },
        { label: 'Score', accessor: (m) => `${m.marksObtained}/${m.maxMarks}`, width: 1, align: 'right' },
        { label: '%', accessor: (m) => `${m.percentage}%`, width: 0.8, align: 'right' },
        { label: 'Grade', key: 'grade', width: 0.8, align: 'right', bold: true },
        { label: 'Result', key: 'status', width: 0.9, align: 'right' },
      ],
      rows: report.marks,
      emptyMessage: 'No published examination marks recorded yet.',
    },
    res
  );
};
