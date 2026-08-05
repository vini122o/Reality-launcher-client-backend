/**
 * Reality Client Backend
 * --------------------
 * Serve manifesto remoto (config, Discord, update, criadores, códigos).
 * Qualquer mudança aqui é puxada pelos launchers no próximo start / refresh.
 *
 * Deploy: Render / Railway / VPS / qualquer host Node.
 * Env:
 *   PORT=3000
 *   ADMIN_TOKEN=troque-isso   (obrigatório pra POST /api/admin/*)
 */

const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');

const PORT = process.env.PORT || 3000;
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || 'troque-este-token';
const DATA_DIR = path.join(__dirname, 'data');
const MANIFEST_FILE = path.join(DATA_DIR, 'manifest.json');

const app = express();
app.use(cors());
app.use(express.json({ limit: '2mb' }));

function ensureData() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(MANIFEST_FILE)) {
    fs.writeFileSync(
      MANIFEST_FILE,
      JSON.stringify(
        {
          version: 1,
          updatedAt: new Date().toISOString(),
          launcher: { latestVersion: '1.0.0', downloadUrl: '', notes: '' },
          discord: {
            reality: 'https://discord.gg/JJHScuCf8y',
            kowa: 'https://discord.gg/6jRn5jKCnd'
          },
          features: { autoCapeMod: true, hideCoreMods: true, offlineSkins: true },
          announcement: { enabled: false, title: '', message: '', url: '' },
          creators: [],
          codes: {}
        },
        null,
        2
      )
    );
  }
}

function readManifest() {
  ensureData();
  return JSON.parse(fs.readFileSync(MANIFEST_FILE, 'utf-8'));
}

function writeManifest(data) {
  ensureData();
  data.updatedAt = new Date().toISOString();
  data.version = (Number(data.version) || 0) + 1;
  fs.writeFileSync(MANIFEST_FILE, JSON.stringify(data, null, 2), 'utf-8');
  return data;
}

function requireAdmin(req, res, next) {
  if (ADMIN_TOKEN === 'troque-este-token') {
    // Token padrão nunca deve ser aceito: ele está escrito no próprio código-fonte,
    // então qualquer pessoa com acesso ao repo consegue usar as rotas admin.
    return res.status(503).json({
      error: 'admin_disabled_default_token',
      message: 'Defina a variável de ambiente ADMIN_TOKEN no servidor para liberar as rotas /api/admin/*.'
    });
  }
  const token = req.headers['x-admin-token'] || req.query.token;
  if (!token || token !== ADMIN_TOKEN) {
    return res.status(401).json({ error: 'unauthorized' });
  }
  next();
}

// ---------- Público ----------

app.get('/', (_req, res) => {
  res.type('html').send(
    '<!doctype html><html><body style="font-family:sans-serif;background:#0b0f14;color:#e8eef7;padding:2rem">' +
    '<h1>Reality Client Backend</h1>' +
    '<p>Online.</p>' +
    '<ul>' +
    '<li><a style="color:#7dd3fc" href="/health">/health</a></li>' +
    '<li><a style="color:#7dd3fc" href="/api/manifest">/api/manifest</a></li>' +
    '<li><a style="color:#7dd3fc" href="/api/update">/api/update</a></li>' +
    '</ul></body></html>'
  );
});

app.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'reality-client-backend' });
});

/** Manifesto completo — o launcher puxa isso no boot */
app.get('/api/manifest', (_req, res) => {
  try {
    res.json(readManifest());
  } catch (e) {
    res.status(500).json({ error: 'manifest_read_failed' });
  }
});

/** Feed de update no formato do updateChecker */
app.get('/api/update', (_req, res) => {
  try {
    const m = readManifest();
    res.json({
      version: m.launcher?.latestVersion || '1.0.0',
      url: m.launcher?.downloadUrl || '',
      notes: m.launcher?.notes || ''
    });
  } catch (e) {
    res.status(500).json({ error: 'update_read_failed' });
  }
});

app.get('/api/creators', (_req, res) => {
  try {
    const m = readManifest();
    res.json({ creators: m.creators || [] });
  } catch (e) {
    res.status(500).json({ error: 'creators_failed' });
  }
});

app.post('/api/redeem', (req, res) => {
  try {
    const code = String(req.body?.code || '').trim().toUpperCase();
    const username = String(req.body?.username || '').trim();
    if (!code) return res.status(400).json({ error: 'missing_code' });

    const m = readManifest();
    const entry = (m.codes || {})[code];
    if (!entry) return res.status(404).json({ error: 'invalid_code' });
    if (entry.usesLeft != null && entry.usesLeft <= 0) {
      return res.status(410).json({ error: 'code_exhausted' });
    }
    if (entry.expiresAt && Date.now() > Date.parse(entry.expiresAt)) {
      return res.status(410).json({ error: 'code_expired' });
    }

    if (entry.usesLeft != null) {
      entry.usesLeft -= 1;
      m.codes[code] = entry;
      // não bumpa version de anúncio público a cada resgate — grava direto
      fs.writeFileSync(MANIFEST_FILE, JSON.stringify(m, null, 2), 'utf-8');
    }

    res.json({
      ok: true,
      reward: entry.reward || null,
      message: entry.message || 'Código resgatado!',
      username: username || null
    });
  } catch (e) {
    res.status(500).json({ error: 'redeem_failed' });
  }
});

// ---------- Admin (só com token) ----------

app.get('/api/admin/manifest', requireAdmin, (_req, res) => {
  res.json(readManifest());
});

/** Substitui o manifesto inteiro (ou merge parcial) */
app.post('/api/admin/manifest', requireAdmin, (req, res) => {
  try {
    const current = readManifest();
    const body = req.body || {};
    const next = {
      ...current,
      ...body,
      launcher: { ...(current.launcher || {}), ...(body.launcher || {}) },
      discord: { ...(current.discord || {}), ...(body.discord || {}) },
      features: { ...(current.features || {}), ...(body.features || {}) },
      announcement: { ...(current.announcement || {}), ...(body.announcement || {}) },
      creators: body.creators != null ? body.creators : current.creators,
      codes: body.codes != null ? body.codes : current.codes
    };
    res.json(writeManifest(next));
  } catch (e) {
    res.status(500).json({ error: 'admin_save_failed', detail: e.message });
  }
});

app.post('/api/admin/creators', requireAdmin, (req, res) => {
  try {
    const m = readManifest();
    m.creators = Array.isArray(req.body?.creators) ? req.body.creators : m.creators;
    res.json(writeManifest(m));
  } catch (e) {
    res.status(500).json({ error: 'admin_creators_failed' });
  }
});

app.post('/api/admin/codes', requireAdmin, (req, res) => {
  try {
    const m = readManifest();
    m.codes = req.body?.codes && typeof req.body.codes === 'object' ? req.body.codes : m.codes;
    res.json(writeManifest(m));
  } catch (e) {
    res.status(500).json({ error: 'admin_codes_failed' });
  }
});

app.post('/api/admin/announcement', requireAdmin, (req, res) => {
  try {
    const m = readManifest();
    m.announcement = { ...(m.announcement || {}), ...(req.body || {}) };
    res.json(writeManifest(m));
  } catch (e) {
    res.status(500).json({ error: 'admin_announcement_failed' });
  }
});

app.post('/api/admin/launcher', requireAdmin, (req, res) => {
  try {
    const m = readManifest();
    m.launcher = { ...(m.launcher || {}), ...(req.body || {}) };
    res.json(writeManifest(m));
  } catch (e) {
    res.status(500).json({ error: 'admin_launcher_failed' });
  }
});

app.listen(PORT, () => {
  ensureData();
  console.log(`[Reality Backend] http://0.0.0.0:${PORT}`);
  console.log(`[Reality Backend] Admin token: ${ADMIN_TOKEN === 'troque-este-token' ? '(PADRÃO — mude ADMIN_TOKEN!)' : '(custom)'}`);
});
