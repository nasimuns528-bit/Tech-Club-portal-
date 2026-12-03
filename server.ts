import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import multer from 'multer';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth, DecodedIdToken } from 'firebase-admin/auth';
import { GoogleGenAI, Type } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import firebaseConfig from './firebase-applet-config.json';

if (!getApps().length) {
  initializeApp({
    projectId: firebaseConfig.projectId,
  });
}

const adminAuth = getAuth();
const PORT = 3000;
const UPLOAD_BASE_DIR = path.resolve(process.cwd(), 'data', 'uploads');

const UPLOAD_META_DIR = path.resolve(UPLOAD_BASE_DIR, '.meta');

const ALLOWED_BUCKETS = new Set([
  'achievements',
  'certificates',
  'events',
  'gallery',
  'reports',
  'projects',
  'profiles',
  'logos',
  'announcements',
]);

const IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const DOC_MIMES = new Set(['application/pdf', 'image/jpeg', 'image/png', 'image/webp']);
const IMAGE_MIME_ALIASES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/pjpeg',
  'image/png',
  'image/x-png',
  'image/webp',
  'application/octet-stream',
  '',
]);
const PDF_MIME_ALIASES = new Set([
  'application/pdf',
  'application/x-pdf',
  'application/octet-stream',
  '',
]);
const SAFE_IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.jfif', '.png', '.webp']);

function detectMagicFileType(buffer: Buffer): { mime: string; ext: string; allowedExts: string[] } | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mime: 'image/jpeg', ext: '.jpg', allowedExts: ['.jpg', '.jpeg', '.jfif'] };
  }
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { mime: 'image/png', ext: '.png', allowedExts: ['.png'] };
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { mime: 'image/webp', ext: '.webp', allowedExts: ['.webp'] };
  }
  if (buffer.length >= 5 && buffer.subarray(0, 5).toString('ascii') === '%PDF-') {
    return { mime: 'application/pdf', ext: '.pdf', allowedExts: ['.pdf'] };
  }
  return null;
}

for (const bucket of ALLOWED_BUCKETS) {
  fs.mkdirSync(path.join(UPLOAD_BASE_DIR, bucket), { recursive: true });
  fs.mkdirSync(path.join(UPLOAD_META_DIR, bucket), { recursive: true });
}

function drainRequestStream(req: Request) {
  if (!req.readableEnded) {
    req.resume();
  }
}

interface AuthRequest extends Request {
  user?: DecodedIdToken;
}

const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    drainRequestStream(req);
    return res.status(401).json({ error: 'Authentication required.' });
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    drainRequestStream(req);
    return res.status(401).json({ error: 'Invalid authorization token.' });
  }
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.user = decoded;
    return next();
  } catch {
    drainRequestStream(req);
    return res.status(401).json({ error: 'Invalid or expired session token.' });
  }
};

function createRateLimiter(maxRequests: number, windowMs: number) {
  const hits = new Map<string, number[]>();
  return (req: Request, res: Response, next: NextFunction) => {
    const key = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const recent = (hits.get(key) || []).filter((ts) => now - ts < windowMs);
    if (recent.length >= maxRequests) {
      drainRequestStream(req);
      return res.status(429).json({ error: 'Too many requests. Please try again later.' });
    }
    recent.push(now);
    hits.set(key, recent);
    return next();
  };
}

const uploadStorage = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

function handleMultipartUpload(req: Request, res: Response, next: NextFunction) {
  uploadStorage.single('file')(req, res, (err: unknown) => {
    if (!err) return next();
    drainRequestStream(req);
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({
          error: 'File exceeds the 10 MB maximum upload size.',
        });
      }
      return res.status(400).json({
        error: `Upload rejected: ${err.message}`,
      });
    }
    return res.status(400).json({
      error: 'Unable to process uploaded file payload.',
    });
  });
}

const sentEmailDedup = new Map<string, number>();

function isGeminiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY;
  return Boolean(key && key.trim() !== '' && key !== 'MY_GEMINI_API_KEY');
}

function getGeminiClient(): GoogleGenAI | null {
  if (!isGeminiConfigured()) return null;
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      aiConfigured: isGeminiConfigured(),
      emailConfigured: Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM),
    });
  });

  app.post('/api/public/rate-check', createRateLimiter(6, 15 * 60 * 1000), (_req, res) => {
    res.json({ allowed: true });
  });

  app.post(
    '/api/uploads',
    createRateLimiter(60, 10 * 60 * 1000),
    requireAuth,
    handleMultipartUpload,
    (req: AuthRequest, res: Response) => {
      try {
        const bucket = String(req.body?.bucket || '').trim();
        const purpose = String(req.body?.purpose || '').trim().toLowerCase();
        if (!ALLOWED_BUCKETS.has(bucket)) {
          return res.status(400).json({ error: 'Invalid upload category.' });
        }
        const file = req.file;
        if (!file || !file.buffer || file.buffer.length === 0) {
          return res.status(400).json({ error: 'No file uploaded or file is empty.' });
        }

        const allowDocs =
          purpose !== 'image' &&
          (bucket === 'reports' ||
            bucket === 'achievements' ||
            bucket === 'certificates' ||
            bucket === 'announcements' ||
            bucket === 'projects');
        const allowedMimes = allowDocs ? DOC_MIMES : IMAGE_MIMES;

        const detected = detectMagicFileType(file.buffer);
        if (!detected) {
          return res.status(400).json({
            error: 'Unsupported or corrupted file content. File signature check failed.',
          });
        }
        if (!allowedMimes.has(detected.mime)) {
          return res.status(400).json({
            error: allowDocs
              ? 'Only valid PDF, JPEG, PNG, and WebP files are permitted.'
              : 'Only valid JPEG, PNG, and WebP images are permitted.',
          });
        }

        const reportedMime = (file.mimetype || '').toLowerCase().trim();
        const mimeAllowed =
          detected.mime === 'application/pdf'
            ? PDF_MIME_ALIASES.has(reportedMime)
            : IMAGE_MIME_ALIASES.has(reportedMime);
        if (!mimeAllowed) {
          return res.status(400).json({
            error: 'Reported MIME type does not match the uploaded file content.',
          });
        }

        const originalExt = path.extname(file.originalname || '').toLowerCase();
        if (originalExt) {
          const validExt =
            detected.mime === 'application/pdf'
              ? detected.allowedExts.includes(originalExt)
              : SAFE_IMAGE_EXTS.has(originalExt);
          if (!validExt) {
            return res.status(400).json({
              error: 'File extension does not match the actual file content.',
            });
          }
        }

        const safeFileName = `${Date.now()}_${crypto.randomBytes(8).toString('hex')}${detected.ext}`;
        const bucketDir = path.resolve(UPLOAD_BASE_DIR, bucket);
        const targetPath = path.resolve(bucketDir, safeFileName);
        if (!targetPath.startsWith(bucketDir + path.sep)) {
          return res.status(400).json({ error: 'Invalid file path.' });
        }

        fs.mkdirSync(bucketDir, { recursive: true });
        fs.writeFileSync(targetPath, file.buffer);

        const metaDir = path.resolve(UPLOAD_META_DIR, bucket);
        fs.mkdirSync(metaDir, { recursive: true });
        const metaPath = path.resolve(metaDir, `${safeFileName}.json`);
        if (metaPath.startsWith(metaDir + path.sep)) {
          fs.writeFileSync(
            metaPath,
            JSON.stringify({
              ownerUid: req.user?.uid || '',
              createdAt: new Date().toISOString(),
            })
          );
        }

        const cleanOriginal = (file.originalname || safeFileName)
          .replace(/[^a-zA-Z0-9._-]/g, '_')
          .slice(0, 120);

        return res.status(201).json({
          url: `/api/files/${bucket}/${safeFileName}`,
          fileName: cleanOriginal || safeFileName,
          fileSize: file.size,
          mimeType: detected.mime,
          uploadedAt: new Date().toISOString(),
        });
      } catch (err) {
        console.error('File upload error:', err);
        return res.status(500).json({ error: 'File upload failed on server.' });
      }
    }
  );

  app.get('/api/files/:bucket/:filename', (req: Request, res: Response) => {
    const bucket = String(req.params.bucket || '');
    const filename = String(req.params.filename || '');
    if (!ALLOWED_BUCKETS.has(bucket) || !/^[a-zA-Z0-9._-]+$/.test(filename)) {
      return res.status(404).json({ error: 'File not found.' });
    }
    const bucketDir = path.resolve(UPLOAD_BASE_DIR, bucket);
    const resolvedPath = path.resolve(bucketDir, filename);
    if (!resolvedPath.startsWith(bucketDir + path.sep) || !fs.existsSync(resolvedPath)) {
      return res.status(404).json({ error: 'File not found.' });
    }
    const ext = path.extname(resolvedPath).toLowerCase();
    const contentTypeMap: Record<string, string> = {
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.jfif': 'image/jpeg',
      '.png': 'image/png',
      '.webp': 'image/webp',
      '.pdf': 'application/pdf',
    };
    res.setHeader('Content-Type', contentTypeMap[ext] || 'application/octet-stream');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.sendFile(resolvedPath);
  });

  app.delete(
    '/api/files/:bucket/:filename',
    createRateLimiter(60, 10 * 60 * 1000),
    requireAuth,
    async (req: AuthRequest, res: Response) => {
      const bucket = String(req.params.bucket || '');
      const filename = String(req.params.filename || '');
      if (!ALLOWED_BUCKETS.has(bucket) || !/^[a-zA-Z0-9._-]+$/.test(filename)) {
        return res.status(404).json({ error: 'File not found.' });
      }

      const bucketDir = path.resolve(UPLOAD_BASE_DIR, bucket);
      const resolvedPath = path.resolve(bucketDir, filename);
      if (!resolvedPath.startsWith(bucketDir + path.sep)) {
        return res.status(400).json({ error: 'Invalid file path.' });
      }

      const metaDir = path.resolve(UPLOAD_META_DIR, bucket);
      const metaPath = path.resolve(metaDir, `${filename}.json`);
      const isBootstrapAdmin = req.user?.email === 'shaiknasimoon09@gmail.com';

      if (metaPath.startsWith(metaDir + path.sep) && fs.existsSync(metaPath)) {
        try {
          const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as { ownerUid?: string };
          if (meta.ownerUid && meta.ownerUid !== req.user?.uid && !isBootstrapAdmin) {
            return res.status(403).json({ error: 'Not authorized to remove this uploaded file.' });
          }
        } catch {
          // Malformed metadata: allow bootstrap admin only
          if (!isBootstrapAdmin) {
            return res.status(403).json({ error: 'Not authorized to remove this uploaded file.' });
          }
        }
      } else if (!isBootstrapAdmin) {
        return res.status(403).json({ error: 'Not authorized to remove this uploaded file.' });
      }

      let deleted = false;
      if (fs.existsSync(resolvedPath)) {
        await fs.promises.unlink(resolvedPath);
        deleted = true;
      }
      if (metaPath.startsWith(metaDir + path.sep) && fs.existsSync(metaPath)) {
        await fs.promises.unlink(metaPath).catch(() => {});
      }

      return res.json({ ok: true, deleted });
    }
  );

  app.post(
    '/api/analytics/ai-insights',
    createRateLimiter(12, 10 * 60 * 1000),
    requireAuth,
    async (req: AuthRequest, res: Response) => {
      const ai = getGeminiClient();
      if (!ai) {
        return res.status(503).json({
          configured: false,
          error: 'Gemini AI insights require GEMINI_API_KEY to be configured in server secrets.',
        });
      }

      const { metrics, clubScope, timeframeLabel } = req.body || {};
      if (!metrics || typeof metrics !== 'object') {
        return res.status(400).json({ error: 'Aggregated analytics metrics are required.' });
      }

      try {
        const sanitizedMetrics = JSON.stringify(metrics).slice(0, 12000);
        const prompt = [
          `Analyze the following genuine aggregated statistics for GITAMW Technical Clubs (${String(clubScope || 'both clubs')}, timeframe: ${String(timeframeLabel || 'all-time')}).`,
          'Strict rules: Base every observation strictly on the provided numbers and anonymized feedback themes. Do NOT invent numbers, student names, or facts. If counts are zero or sparse, explicitly note insufficient data rather than extrapolating.',
          `Aggregated Metrics JSON: ${sanitizedMetrics}`,
        ].join('\n\n');

        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: prompt,
          config: {
            systemInstruction:
              'You are an academic technical club analytics advisor. Produce concise, evidence-grounded analytical summaries strictly from the aggregated counts provided.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                summary: { type: Type.STRING },
                participationTrends: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                areasForImprovement: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                feedbackThemes: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                recommendations: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                inactivePatternObservations: { type: Type.STRING },
              },
              required: [
                'summary',
                'participationTrends',
                'areasForImprovement',
                'feedbackThemes',
                'recommendations',
                'inactivePatternObservations',
              ],
            },
          },
        });

        const parsed = JSON.parse((response.text || '{}').trim());
        return res.json({ configured: true, insights: parsed });
      } catch (err: unknown) {
        console.error('Gemini analytics error:', err);
        return res.status(502).json({
          configured: true,
          error: 'Unable to generate AI insights right now. Database-driven analytics remain available.',
        });
      }
    }
  );

  app.post(
    '/api/notifications/email',
    createRateLimiter(25, 10 * 60 * 1000),
    requireAuth,
    async (req: AuthRequest, res: Response) => {
      const { to, subject, html, text, clubName, category, dedupKey } = req.body || {};
      const emailStr = String(to || '').trim();
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(emailStr)) {
        return res.status(400).json({ error: 'Valid recipient email address is required.' });
      }
      if (!subject || !String(subject).trim() || (!html && !text)) {
        return res.status(400).json({ error: 'Subject and email content are required.' });
      }

      if (dedupKey) {
        const key = String(dedupKey);
        const prev = sentEmailDedup.get(key);
        if (prev && Date.now() - prev < 24 * 60 * 60 * 1000) {
          return res.status(409).json({
            status: 'duplicate_prevented',
            error: 'Duplicate notification prevented for this action.',
          });
        }
      }

      const apiKey = process.env.RESEND_API_KEY;
      const fromAddr = process.env.EMAIL_FROM;
      if (!apiKey || !fromAddr) {
        return res.status(200).json({
          configured: false,
          status: 'pending_configuration',
          message: 'Transactional email provider (RESEND_API_KEY / EMAIL_FROM) is not configured yet.',
        });
      }

      try {
        const escapeHtml = (str: string) =>
          str
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');

        const safeClub = escapeHtml(String(clubName || 'Technical Clubs Portal'));
        const safeSubject = escapeHtml(String(subject));
        const safeCategory = escapeHtml(String(category || 'Notice'));
        const safeBody = text
          ? `<p>${escapeHtml(String(text)).replace(/\n/g, '<br />')}</p>`
          : `<p>${escapeHtml(String(html || ''))}</p>`;

        const brandedHtml = `
          <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden;">
            <div style="background: #0f172a; color: #ffffff; padding: 20px 24px;">
              <p style="margin: 0; font-size: 12px; letter-spacing: 0.05em; color: #94a3b8;">GITAMW · ${safeClub}</p>
              <h2 style="margin: 6px 0 0; font-size: 18px; font-weight: 600;">${safeSubject}</h2>
            </div>
            <div style="padding: 24px; color: #1e293b; font-size: 14px; line-height: 1.6;">
              ${safeBody}
            </div>
            <div style="background: #f8fafc; padding: 14px 24px; font-size: 12px; color: #64748b; border-top: 1px solid #e2e8f0;">
              Gouthami Institute of Technology and Management for Women · Dept. of CSE · Category: ${safeCategory}
            </div>
          </div>
        `;

        const resp = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: fromAddr,
            to: [emailStr],
            subject: String(subject).slice(0, 200),
            html: brandedHtml,
            text: text ? String(text) : undefined,
          }),
        });

        const payload = (await resp.json().catch(() => ({}))) as { id?: string; message?: string };
        if (!resp.ok) {
          return res.status(502).json({
            configured: true,
            status: 'failed',
            error: payload.message || 'Email provider returned an error.',
          });
        }

        if (dedupKey) {
          sentEmailDedup.set(String(dedupKey), Date.now());
        }

        return res.json({
          configured: true,
          status: 'sent',
          providerId: payload.id || '',
        });
      } catch {
        return res.status(502).json({
          configured: true,
          status: 'failed',
          error: 'Failed to reach transactional email provider.',
        });
      }
    }
  );

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`GITAMW Technical Clubs Portal running on port ${PORT}`);
  });
}

startServer();
