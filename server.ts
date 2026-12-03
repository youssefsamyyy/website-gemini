import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 8080);
const CONSULTATION_RECIPIENT =
  process.env.CONSULTATION_RECIPIENT_EMAIL || 'a.barakat@cloud-11.com';
const CONSULTATION_WEBHOOK_URL = process.env.CONSULTATION_WEBHOOK_URL || '';
const RESEND_API_KEY = process.env.RESEND_API_KEY || '';
const CONSULTATION_FROM_EMAIL = process.env.CONSULTATION_FROM_EMAIL || '';

interface ConsultationPayload {
  fullName?: string;
  businessEmail?: string;
  company?: string;
  country?: string;
  industry?: string;
  employees?: string;
  expectedUsers?: string;
  preferredEdition?: string;
  objectives?: string;
  requirements?: string;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '256kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      service: 'cloud11-gemini-enterprise-portal',
      webhookConfigured: Boolean(CONSULTATION_WEBHOOK_URL),
      emailConfigured: Boolean(RESEND_API_KEY && CONSULTATION_FROM_EMAIL),
    });
  });

  app.post('/api/proposal', async (req: Request, res: Response) => {
    const proposalText = String(req.body?.proposalText || '').trim();
    const customerName = String(req.body?.customerName || '').trim() || 'Enterprise Customer';
    const contactName = String(req.body?.contactName || '').trim();

    if (!proposalText || proposalText.length > 100000) {
      res.status(400).json({ error: 'A valid proposal summary is required.' });
      return;
    }

    const subject = `Cloud 11 Gemini Enterprise Proposal — ${customerName}`;
    if (RESEND_API_KEY && CONSULTATION_FROM_EMAIL) {
      try {
        const emailRes = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${RESEND_API_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: CONSULTATION_FROM_EMAIL,
            to: [CONSULTATION_RECIPIENT],
            subject,
            text: [`Customer: ${customerName}`, `Contact: ${contactName || 'N/A'}`, '', proposalText].join('\\n'),
          }),
        });
        if (!emailRes.ok) {
          const providerError = await emailRes.text();
          throw new Error(`Email provider responded with ${emailRes.status}: ${providerError}`);
        }
        res.json({
          delivered: true,
          message: `Proposal successfully emailed to ${CONSULTATION_RECIPIENT}.`,
        });
        return;
      } catch (err) {
        console.error('Proposal email delivery error:', err);
        res.status(502).json({ error: 'Proposal email delivery failed. Please retry.' });
        return;
      }
    }

    const mailBody = encodeURIComponent([`Customer: ${customerName}`, `Contact: ${contactName || 'N/A'}`, '', proposalText].join('\\n'));
    res.json({
      delivered: false,
      message: 'Automatic email is not configured yet. Open the pre-filled email to send this proposal manually.',
      mailtoUrl: `mailto:${CONSULTATION_RECIPIENT}?subject=${encodeURIComponent(subject)}&body=${mailBody}`,
    });
  });

  app.post('/api/consultation', async (req: Request, res: Response) => {
    const body = (req.body || {}) as ConsultationPayload;
    const fullName = String(body.fullName || '').trim();
    const businessEmail = String(body.businessEmail || '').trim();
    const company = String(body.company || '').trim();

    if (!fullName || !company || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(businessEmail)) {
      res.status(400).json({
        error: 'Valid fullName, businessEmail, and company are required.',
      });
      return;
    }

    const structuredRecord = {
      submittedAt: new Date().toISOString(),
      fullName,
      businessEmail,
      company,
      country: String(body.country || ''),
      industry: String(body.industry || ''),
      employees: String(body.employees || ''),
      expectedUsers: String(body.expectedUsers || ''),
      preferredEdition: String(body.preferredEdition || ''),
      objectives: String(body.objectives || ''),
      requirements: String(body.requirements || ''),
    };

    const briefText = [
      'CLOUD 11 | GEMINI ENTERPRISE CONSULTATION BRIEF',
      `Submitted: ${structuredRecord.submittedAt}`,
      `Name: ${structuredRecord.fullName}`,
      `Business Email: ${structuredRecord.businessEmail}`,
      `Company: ${structuredRecord.company}`,
      `Country: ${structuredRecord.country}`,
      `Industry: ${structuredRecord.industry}`,
      `Employees: ${structuredRecord.employees}`,
      `Expected Users: ${structuredRecord.expectedUsers}`,
      `Preferred Edition: ${structuredRecord.preferredEdition}`,
      `Objectives: ${structuredRecord.objectives || 'N/A'}`,
      `Additional Requirements: ${structuredRecord.requirements || 'N/A'}`,
    ].join('\n');

    if (RESEND_API_KEY && CONSULTATION_FROM_EMAIL) {
      try {
        const emailRes = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${RESEND_API_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: CONSULTATION_FROM_EMAIL,
            to: [CONSULTATION_RECIPIENT],
            reply_to: businessEmail,
            subject: `Gemini Enterprise Proposal Request — ${company}`,
            text: briefText,
          }),
        });
        if (!emailRes.ok) {
          const providerError = await emailRes.text();
          throw new Error(`Email provider responded with ${emailRes.status}: ${providerError}`);
        }
        res.json({
          delivered: true,
          mode: 'email',
          message: `Your proposal request was successfully emailed to ${CONSULTATION_RECIPIENT}.`,
        });
        return;
      } catch (err) {
        console.error('Consultation email delivery error:', err);
        res.status(502).json({
          error: 'Email delivery failed. Please try again later or contact Cloud 11 directly.',
        });
        return;
      }
    }

    if (CONSULTATION_WEBHOOK_URL) {
      try {
        const webhookRes = await fetch(CONSULTATION_WEBHOOK_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(structuredRecord),
        });
        if (!webhookRes.ok) {
          throw new Error(`Webhook responded with ${webhookRes.status}`);
        }
        res.json({
          delivered: true,
          mode: 'webhook',
          message:
            'Your consultation discovery brief has been dispatched to Cloud 11.',
        });
        return;
      } catch (err) {
        console.error('Consultation webhook delivery error:', err);
        res.status(502).json({
          error:
            'Configured consultation webhook failed to accept the submission. Please retry or email Cloud 11 directly.',
        });
        return;
      }
    }

    const mailSubject = encodeURIComponent(
      `Gemini Enterprise Consultation Request — ${company}`
    );
    const mailBody = encodeURIComponent(briefText);
    const mailtoUrl = `mailto:${CONSULTATION_RECIPIENT}?subject=${mailSubject}&body=${mailBody}`;

    res.json({
      delivered: false,
      mode: 'unconfigured',
      message: `No automated email or CRM webhook transport is configured on this server yet (set RESEND_API_KEY and CONSULTATION_FROM_EMAIL to enable automatic email dispatch). No message was sent automatically—use the pre-filled email draft to ${CONSULTATION_RECIPIENT} or download your brief below.`,
      mailtoUrl,
      briefText,
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Cloud 11 Gemini Enterprise Portal listening on port ${PORT}`);
  });
}

startServer();
