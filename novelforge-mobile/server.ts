import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  executeAIProxy,
  getExplicitCacheSize,
  isPinConfigured,
  verifyPinValue,
  type CloudflareEnv,
  type ProxyPayload,
} from './functions/api/ai-proxy';
import {
  executeDriveSync,
  type DriveSyncEnv,
  type DriveSyncPayload,
} from './functions/api/drive-sync';
import { STEP_KEYS } from './functions/api/pipeline-worker';
import { timingSafeEqualStrings } from './src/utils/aiProxyShared';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type ProcessProxyEnv = CloudflareEnv & DriveSyncEnv;

function getProcessEnv(): ProcessProxyEnv {
  return {
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    DEEPSEEK_API_KEY: process.env.DEEPSEEK_API_KEY,
    OPENAI_API_KEY: process.env.OPENAI_API_KEY,
    ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY,
    APP_ACCESS_PIN: process.env.APP_ACCESS_PIN,
    DRIVE_BRIDGE_URL: process.env.DRIVE_BRIDGE_URL,
    DRIVE_BRIDGE_SECRET: process.env.DRIVE_BRIDGE_SECRET,
  };
}

const FORWARDED_HEADERS = [
  'Content-Type',
  'Cache-Control',
  'Connection',
  'X-Accel-Buffering',
] as const;

async function pipeWebResponseToExpress(webRes: Response, res: express.Response): Promise<void> {
  res.status(webRes.status);
  for (const headerName of FORWARDED_HEADERS) {
    const val = webRes.headers.get(headerName);
    if (val) {
      res.setHeader(headerName, val);
    }
  }

  const contentType = webRes.headers.get('Content-Type') ?? '';
  if (contentType.includes('text/event-stream') && webRes.body) {
    res.flushHeaders?.();
    const reader = webRes.body.getReader();
    let clientClosed = false;
    const onClose = () => {
      if (!res.writableEnded) {
        clientClosed = true;
        void reader.cancel();
      }
    };
    res.on('close', onClose);
    try {
      while (!clientClosed) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value && !clientClosed) {
          res.write(value);
        }
      }
    } catch {
      // Upstream closed or client disconnected
    } finally {
      res.off('close', onClose);
      reader.releaseLock();
      if (!res.writableEnded) {
        res.end();
      }
    }
    return;
  }

  const bodyText = await webRes.text();
  res.send(bodyText);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));
  // Return structured JSON 400 on malformed JSON bodies instead of Express default HTML stack traces
  app.use(
    (
      err: Error & { status?: number; type?: string },
      _req: express.Request,
      res: express.Response,
      next: express.NextFunction,
    ) => {
      if (err && (err.type === 'entity.parse.failed' || err.status === 400)) {
        res.status(400).json({ error: 'Invalid JSON request body.' });
        return;
      }
      next(err);
    },
  );

  const verifyExpressPin = (req: express.Request): boolean =>
    verifyPinValue(req.header('X-App-Pin') ?? undefined, getProcessEnv());

  const getHealthPayload = (req: express.Request) => {
    const env = getProcessEnv();
    return {
      ok: true,
      runtime: 'local-express',
      pinRequired: isPinConfigured(env),
      pinValid: verifyPinValue(req.header('X-App-Pin') ?? undefined, env),
      providers: {
        gemini: Boolean(env.GEMINI_API_KEY && env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
        deepseek: Boolean(env.DEEPSEEK_API_KEY),
        openai: Boolean(env.OPENAI_API_KEY),
        anthropic: Boolean(env.ANTHROPIC_API_KEY),
      },
      explicitCacheEntries: getExplicitCacheSize(),
    };
  };

  app.get('/api/health', (req, res) => {
    res.json(getHealthPayload(req));
  });

  app.get('/api/ai-proxy', (req, res) => {
    res.json(getHealthPayload(req));
  });

  app.post('/api/ai-proxy', async (req, res) => {
    if (!verifyExpressPin(req)) {
      res.status(401).json({ error: 'Invalid or missing X-App-Pin header.', code: 'PIN_REQUIRED' });
      return;
    }
    try {
      const payload = (req.body ?? {}) as ProxyPayload;
      const webRes = await executeAIProxy(payload, getProcessEnv());
      await pipeWebResponseToExpress(webRes, res);
    } catch (err) {
      if (res.headersSent) {
        if (!res.writableEnded) {
          res.write(
            `data: ${JSON.stringify({
              type: 'error',
              error: err instanceof Error ? err.message : 'AI proxy streaming failed.',
            })}\n\n`,
          );
          res.end();
        }
        return;
      }
      const error = err as Error & { statusCode?: number; status?: number };
      const status = error.statusCode || error.status || 500;
      res.status(status).json({
        error: error.message || 'AI proxy request failed.',
      });
    }
  });

  app.get('/api/pipeline-worker', (req, res) => {
    const env = getProcessEnv();
    res.json({
      ok: true,
      runtime: 'local-express',
      worker: 'pipeline-worker',
      pinRequired: isPinConfigured(env),
      pinValid: verifyPinValue(req.header('X-App-Pin') ?? undefined, env),
      supabaseConfigured: Boolean(
        process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY,
      ),
      webhookProtected: Boolean(process.env.PIPELINE_WEBHOOK_SECRET?.trim()),
    });
  });

  app.post('/api/pipeline-worker', async (req, res) => {
    const expectedWebhookSecret = process.env.PIPELINE_WEBHOOK_SECRET?.trim() ?? '';
    if (expectedWebhookSecret) {
      const providedWebhookSecret = (req.header('X-Pipeline-Secret') ?? '').trim();
      if (!timingSafeEqualStrings(providedWebhookSecret, expectedWebhookSecret)) {
        res.status(401).json({ error: 'Unauthorized pipeline webhook call.' });
        return;
      }
    }
    if (!verifyExpressPin(req)) {
      res.status(401).json({ error: 'Invalid or missing X-App-Pin header.', code: 'PIN_REQUIRED' });
      return;
    }
    try {
      const {
        runId,
        stepNumber,
        stepKey,
        ...proxyArgs
      } = (req.body ?? {}) as ProxyPayload & {
        runId?: string;
        stepNumber?: number;
        stepKey?: string;
      };

      if (
        !runId ||
        typeof runId !== 'string' ||
        !runId.trim() ||
        typeof stepNumber !== 'number' ||
        !Number.isInteger(stepNumber) ||
        stepNumber < 1 ||
        stepNumber > 7
      ) {
        res.status(400).json({ error: 'Valid runId and integer stepNumber (1-7) are required.' });
        return;
      }

      const proxyRes = await executeAIProxy(
        { ...proxyArgs, stream: false },
        getProcessEnv(),
      );
      if (!proxyRes.ok) {
        await pipeWebResponseToExpress(proxyRes, res);
        return;
      }

      const result = (await proxyRes.json()) as {
        text: string;
        thinking?: string;
        telemetry: unknown;
      };
      const nextStepKey = stepNumber < 7 ? STEP_KEYS[stepNumber] : null;

      res.json({
        ok: true,
        runId,
        stepNumber,
        stepKey: stepKey ?? STEP_KEYS[stepNumber - 1],
        nextStep: stepNumber < 7 ? stepNumber + 1 : null,
        nextStepKey,
        text: result.text,
        ...(result.thinking ? { thinking: result.thinking } : {}),
        telemetry: result.telemetry,
        processedBy: 'pipeline-worker',
        completedAt: new Date().toISOString(),
      });
    } catch (err) {
      const error = err as Error & { statusCode?: number; status?: number };
      const status = error.statusCode || error.status || 500;
      res.status(status).json({
        error: error.message || 'Pipeline worker execution failed.',
      });
    }
  });

  app.get('/api/drive-sync', (req, res) => {
    const env = getProcessEnv();
    res.json({
      ok: true,
      runtime: 'local-express',
      configured: Boolean(env.DRIVE_BRIDGE_URL?.trim()),
      hasServerSecret: Boolean(env.DRIVE_BRIDGE_SECRET?.trim()),
      pinRequired: isPinConfigured(env),
      pinValid: verifyPinValue(req.header('X-App-Pin') ?? undefined, env),
    });
  });

  app.post('/api/drive-sync', async (req, res) => {
    if (!verifyExpressPin(req)) {
      res.status(401).json({ error: 'Invalid or missing X-App-Pin header.', code: 'PIN_REQUIRED' });
      return;
    }
    try {
      const payload = (req.body ?? {}) as DriveSyncPayload;
      const webRes = await executeDriveSync(payload, getProcessEnv());
      await pipeWebResponseToExpress(webRes, res);
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: `Failed to execute Drive Sync: ${
          err instanceof Error ? err.message : String(err)
        }`,
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`NovelForge Mobile server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start NovelForge server:', err);
  process.exit(1);
});
