import 'dotenv/config';
import { timingSafeEqual } from 'crypto';
import express from 'express';
import cors from 'cors';
import { initializeWhatsAppSession, getSessionStatus, deleteSession, sendMessage, restoreExistingSessions, startInboundDelivery, validSessionId, BridgeNotReadyError } from './whatsappClient';

const app = express();
app.use(cors());
app.use(express.json({ limit: '32kb' }));
const expectedSecret = (process.env.WHATSAPP_WEBHOOK_SECRET || '').trim();
const configuredEnv = (process.env.ENVIRONMENT?.trim() || process.env.NODE_ENV?.trim() || '').toLowerCase();
const production = configuredEnv === 'production';
app.use('/api/sessions', (req, res, next) => {
  if (!expectedSecret) {
    if (production) return res.sendStatus(503);
    return next();
  }
  const provided = Buffer.from(req.get('X-WhatsApp-Bridge-Secret') || '');
  const expected = Buffer.from(expectedSecret);
  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) {
    return res.sendStatus(401);
  }
  next();
});
app.param('sessionId', (_req, res, next, sessionId) => {
  if (!validSessionId(sessionId)) return res.sendStatus(400);
  next();
});

const PORT = Number(process.env.PORT) || 3002;
const HOST = (process.env.HOST || '').trim() || (production ? '0.0.0.0' : '127.0.0.1');

app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'whatsapp-bridge' });
});

app.post('/api/sessions/:sessionId', async (req, res) => {
  const { sessionId } = req.params;
  try {
    await initializeWhatsAppSession(sessionId);
    res.json({ success: true, message: `Session ${sessionId} initialized` });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Failed to initialize session' });
  }
});

app.get('/api/sessions/:sessionId/status', (req, res) => {
  const { sessionId } = req.params;
  const status = getSessionStatus(sessionId);
  res.json(status);
});

app.delete('/api/sessions/:sessionId', (req, res) => {
  const { sessionId } = req.params;
  deleteSession(sessionId);
  res.json({ success: true, message: `Session ${sessionId} deleted` });
});

app.post('/api/sessions/:sessionId/send', async (req, res) => {
  const { sessionId } = req.params;
  const { jid, text } = req.body;
  if (typeof jid !== 'string' || typeof text !== 'string' || !jid || !text) {
    return res.status(400).json({ success: false, error: 'Missing jid or text in request body' });
  }
  try {
    const messageId = await sendMessage(sessionId, jid, text);
    res.json({ success: true, message_id: messageId });
  } catch (error) {
    if (error instanceof BridgeNotReadyError) return res.sendStatus(425);
    res.status(500).json({ success: false, error: 'Delivery outcome unknown' });
  }
});

app.listen(PORT, HOST, async () => {
  console.log(`WhatsApp Bridge running on ${HOST}:${PORT}`);
  startInboundDelivery();
  // Restore any sessions that were persisted to disk before this process started.
  await restoreExistingSessions();
});
