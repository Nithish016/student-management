import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { buildEduManageEmailTemplate } from './emailTemplates.js';

const DEDUPE_TTL_MS = 15 * 60 * 1000;
const recentEmailCache = new Map();
let cachedTransporter = null;
let cachedEtherealAccount = null;

export const isSmtpConfigured = () =>
  Boolean(
    env.smtp.enabled &&
      env.smtp.host &&
      env.smtp.host !== 'smtp.example.com' &&
      env.smtp.user &&
      env.smtp.user !== 'your_smtp_username' &&
      env.smtp.pass &&
      env.smtp.pass !== 'your_smtp_password'
  );

export const clearEmailDedupeCache = () => {
  recentEmailCache.clear();
};

export const normalizeUniqueEmails = (emails = []) => {
  const seen = new Set();
  for (const raw of emails) {
    if (typeof raw !== 'string') continue;
    const normalized = raw.trim().toLowerCase();
    if (normalized && normalized.includes('@')) {
      seen.add(normalized);
    }
  }
  return Array.from(seen);
};

export const filterNonDuplicateEmails = (emails = [], dedupeKey = '') => {
  const unique = normalizeUniqueEmails(emails);
  if (!dedupeKey) return unique;

  const now = Date.now();
  // Prune expired cache keys
  for (const [k, expiresAt] of recentEmailCache.entries()) {
    if (expiresAt <= now) recentEmailCache.delete(k);
  }

  return unique.filter((email) => {
    const cacheKey = `${dedupeKey}::${email}`;
    const existing = recentEmailCache.get(cacheKey);
    if (existing && existing > now) {
      return false;
    }
    return true;
  });
};

const markEmailSentInCache = (email, dedupeKey) => {
  if (!dedupeKey) return;
  recentEmailCache.set(`${dedupeKey}::${email}`, Date.now() + DEDUPE_TTL_MS);
};

export const getOrCreateTransporter = async ({ allowEthereal = false } = {}) => {
  if (isSmtpConfigured()) {
    if (!cachedTransporter) {
      cachedTransporter = nodemailer.createTransport({
        host: env.smtp.host,
        port: env.smtp.port,
        secure: env.smtp.secure,
        auth: {
          user: env.smtp.user,
          pass: env.smtp.pass,
        },
      });
    }
    return { transporter: cachedTransporter, mode: 'smtp' };
  }

  if (env.smtp.enabled && (env.smtp.useEthereal || allowEthereal) && env.nodeEnv !== 'production') {
    if (!cachedEtherealAccount) {
      cachedEtherealAccount = await nodemailer.createTestAccount();
    }
    const etherealTransporter = nodemailer.createTransport({
      host: cachedEtherealAccount.smtp.host,
      port: cachedEtherealAccount.smtp.port,
      secure: cachedEtherealAccount.smtp.secure,
      auth: {
        user: cachedEtherealAccount.user,
        pass: cachedEtherealAccount.pass,
      },
    });
    return { transporter: etherealTransporter, mode: 'ethereal', testAccount: cachedEtherealAccount };
  }

  return { transporter: null, mode: 'disabled' };
};

export const sendTemplatedEmail = async ({
  recipients = [],
  subject,
  html,
  text,
  dedupeKey = '',
  transporterOverride = null,
}) => {
  if (!env.smtp.enabled && !transporterOverride) {
    return { status: 'SKIPPED', sentCount: 0, skippedDuplicates: 0, error: 'Email disabled by env' };
  }

  const validInputs = recipients.filter((r) => typeof r === 'string' && r.trim().includes('@'));
  const uniqueInput = normalizeUniqueEmails(validInputs);
  const eligible = filterNonDuplicateEmails(uniqueInput, dedupeKey);
  const skippedDuplicates = Math.max(0, validInputs.length - eligible.length);

  if (eligible.length === 0) {
    return {
      status: 'SKIPPED',
      sentCount: 0,
      skippedDuplicates,
      error: skippedDuplicates > 0 ? 'All recipients suppressed as duplicate deliveries' : 'No recipients',
    };
  }

  let transporter = transporterOverride;
  let mode = transporterOverride ? 'custom' : 'disabled';

  if (!transporter) {
    const resolved = await getOrCreateTransporter({ allowEthereal: false });
    transporter = resolved.transporter;
    mode = resolved.mode;
  }

  if (!transporter) {
    console.info(
      `[EmailService] SMTP not configured; skipped "${subject}" for ${eligible.length} recipient(s).`
    );
    return {
      status: 'SKIPPED',
      sentCount: 0,
      skippedDuplicates,
      mode,
      error: 'SMTP credentials are not configured',
    };
  }

  let sentCount = 0;
  let lastError = '';
  const messageIds = [];
  const previewUrls = [];

  for (const recipientEmail of eligible) {
    try {
      const info = await transporter.sendMail({
        from: env.smtp.from,
        to: recipientEmail,
        subject,
        html,
        text,
      });
      markEmailSentInCache(recipientEmail, dedupeKey);
      sentCount += 1;
      if (info?.messageId) messageIds.push(info.messageId);
      const preview = nodemailer.getTestMessageUrl?.(info);
      if (preview) previewUrls.push(preview);
    } catch (err) {
      lastError = err.message;
      console.error(`[EmailService] Failed sending "${subject}" to ${recipientEmail}: ${err.message}`);
    }
  }

  const status = sentCount > 0 ? 'SENT' : 'FAILED';
  console.info(
    `[EmailService] mode=${mode} status=${status} sent=${sentCount}/${eligible.length} subject="${subject}"`
  );

  return {
    status,
    mode,
    sentCount,
    skippedDuplicates,
    messageIds,
    previewUrls,
    error: lastError,
  };
};

export const sendDevelopmentTestEmail = async ({ to, requestedBy = 'Administrator', transporterOverride = null }) => {
  const rendered = buildEduManageEmailTemplate({
    category: 'GENERAL',
    title: 'SMTP Development Email Verification',
    message:
      'This test message confirms your EduManage Nodemailer SMTP pipeline and responsive HTML email branding are configured properly.',
    details: [
      { label: 'Environment', value: env.nodeEnv },
      { label: 'SMTP Host', value: isSmtpConfigured() ? env.smtp.host : 'Ethereal Development Sandbox' },
      { label: 'Sender Address', value: env.smtp.from },
    ],
    actionUrl: '/admin/notifications',
    actionText: 'Open Notification Center',
    senderName: requestedBy,
  });

  if (transporterOverride) {
    return sendTemplatedEmail({
      recipients: [to],
      ...rendered,
      transporterOverride,
    });
  }

  const { transporter, mode, testAccount } = await getOrCreateTransporter({ allowEthereal: true });
  if (!transporter) {
    return {
      status: 'SKIPPED',
      mode,
      sentCount: 0,
      error: 'Email delivery is disabled or SMTP/Ethereal test account could not be initialized.',
    };
  }

  const result = await sendTemplatedEmail({
    recipients: [to],
    ...rendered,
    transporterOverride: transporter,
  });

  return {
    ...result,
    mode,
    testInboxUser: testAccount?.user || null,
  };
};

export const queueAsyncTask = (taskFn) => {
  setImmediate(() => {
    Promise.resolve()
      .then(taskFn)
      .catch((err) => {
        console.error('[EmailService] Background email job failed:', err.message);
      });
  });
};
