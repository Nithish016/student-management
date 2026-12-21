import { env } from '../config/env.js';

const escapeHtml = (val = '') =>
  String(val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const CATEGORY_COLORS = {
  ASSIGNMENT: { bg: '#eef2ff', text: '#3730a3', label: 'Assignment' },
  TIMETABLE: { bg: '#ecfdf5', text: '#065f46', label: 'Timetable' },
  ATTENDANCE: { bg: '#fffbeb', text: '#92400e', label: 'Attendance' },
  EXAMINATION: { bg: '#f0f9ff', text: '#075985', label: 'Examination' },
  RESULT: { bg: '#ecfdf5', text: '#047857', label: 'Results' },
  FEE: { bg: '#fef2f2', text: '#991b1b', label: 'Fee Notice' },
  GENERAL: { bg: '#f1f5f9', text: '#334155', label: 'Announcement' },
};

export const buildEduManageEmailTemplate = ({
  category = 'GENERAL',
  title,
  message,
  details = [],
  actionUrl = '',
  actionText = 'View in EduManage',
  senderName = 'EduManage System',
}) => {
  const cat = CATEGORY_COLORS[category] || CATEGORY_COLORS.GENERAL;
  const fullActionUrl = actionUrl
    ? actionUrl.startsWith('http')
      ? actionUrl
      : `${env.clientUrl.replace(/\/$/, '')}${actionUrl.startsWith('/') ? '' : '/'}${actionUrl}`
    : '';

  const subject = `[EduManage] ${cat.label}: ${title}`;

  const detailRowsHtml =
    Array.isArray(details) && details.length > 0
      ? `
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:20px 0;border:1px solid #e2e8f0;border-radius:8px;overflow:hidden;">
        ${details
          .map(
            (d) => `
          <tr>
            <td style="padding:10px 14px;background:#f8fafc;color:#475569;font-size:13px;font-weight:600;border-bottom:1px solid #e2e8f0;width:38%;">${escapeHtml(
              d.label
            )}</td>
            <td style="padding:10px 14px;background:#ffffff;color:#0f172a;font-size:13px;border-bottom:1px solid #e2e8f0;">${escapeHtml(
              d.value
            )}</td>
          </tr>`
          )
          .join('')}
      </table>`
      : '';

  const ctaHtml = fullActionUrl
    ? `<div style="margin-top:24px;">
        <a href="${escapeHtml(fullActionUrl)}" style="display:inline-block;padding:11px 22px;background:#4338ca;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;border-radius:8px;">
          ${escapeHtml(actionText)}
        </a>
      </div>`
    : '';

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:28px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
          <tr>
            <td style="background:#0f172a;padding:24px 28px;">
              <div style="font-size:18px;font-weight:700;color:#ffffff;letter-spacing:-0.01em;">EduManage</div>
              <div style="font-size:12px;color:#c7d2fe;margin-top:3px;">College Academic & ERP Notifications</div>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;">
              <span style="display:inline-block;padding:4px 10px;border-radius:999px;background:${cat.bg};color:${cat.text};font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;">
                ${escapeHtml(cat.label)}
              </span>
              <h1 style="margin:14px 0 10px;font-size:20px;line-height:1.3;color:#0f172a;font-weight:700;">
                ${escapeHtml(title)}
              </h1>
              <p style="margin:0;font-size:14px;line-height:1.6;color:#334155;white-space:pre-line;">
                ${escapeHtml(message)}
              </p>
              ${detailRowsHtml}
              ${ctaHtml}
              <p style="margin:26px 0 0;font-size:12px;color:#64748b;">
                Sent by ${escapeHtml(senderName)} via EduManage College ERP.
              </p>
            </td>
          </tr>
          <tr>
            <td style="background:#f8fafc;padding:16px 28px;border-top:1px solid #e2e8f0;font-size:11px;color:#64748b;">
              This is an automated academic notification from EduManage. Please sign in to the portal for full details.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const detailText =
    Array.isArray(details) && details.length > 0
      ? `\n\n${details.map((d) => `${d.label}: ${d.value}`).join('\n')}`
      : '';
  const actionTextLine = fullActionUrl ? `\n\n${actionText}: ${fullActionUrl}` : '';
  const text = `${subject}\n\n${message}${detailText}${actionTextLine}\n\nSent by ${senderName}`;

  return { subject, html, text };
};

export const buildAssignmentEmailTemplate = ({
  title,
  subjectCode,
  subjectName,
  dueDate,
  maxMarks,
  actionUrl,
  senderName,
}) =>
  buildEduManageEmailTemplate({
    category: 'ASSIGNMENT',
    title: `New Assignment: ${title}`,
    message: `A new coursework assignment has been published for ${subjectCode} — ${subjectName}. Please review instructions and submit before the deadline.`,
    details: [
      { label: 'Subject', value: `${subjectCode} — ${subjectName}` },
      { label: 'Deadline', value: new Date(dueDate).toLocaleString('en-US') },
      { label: 'Maximum Marks', value: String(maxMarks) },
    ],
    actionUrl,
    actionText: 'Open Assignment',
    senderName,
  });

export const buildTimetableEmailTemplate = ({
  title,
  message,
  dayOfWeek,
  startTime,
  endTime,
  roomNumber,
  section,
  actionUrl,
  senderName,
}) =>
  buildEduManageEmailTemplate({
    category: 'TIMETABLE',
    title,
    message,
    details: [
      { label: 'Day', value: dayOfWeek },
      { label: 'Time Slot', value: `${startTime} – ${endTime}` },
      { label: 'Classroom', value: roomNumber },
      { label: 'Section', value: section || 'A' },
    ],
    actionUrl,
    actionText: 'View Timetable',
    senderName,
  });
