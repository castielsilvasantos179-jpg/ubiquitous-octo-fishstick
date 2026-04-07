const express = require('express');
const Database = require('better-sqlite3');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;

// ─── Banco de Dados ───────────────────────────────────────────────────────────
// Na Vercel, o sistema de arquivos é read-only exceto /tmp
const DB_PATH = process.env.NODE_ENV === 'production'
  ? '/tmp/links.db'
  : path.join(__dirname, 'links.db');

const db = new Database(DB_PATH);

// Habilita WAL mode para melhor performance em alta concorrência
db.pragma('journal_mode = WAL');
db.pragma('synchronous = NORMAL');

// Criação da tabela principal
db.exec(`
  CREATE TABLE IF NOT EXISTS links (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    slug        TEXT    NOT NULL UNIQUE,
    destination TEXT    NOT NULL,
    clicks      INTEGER NOT NULL DEFAULT 0,
    redirect    INTEGER NOT NULL DEFAULT 302,
    created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
    updated_at  TEXT    NOT NULL DEFAULT (datetime('now'))
  );
`);

// ─── Middlewares ──────────────────────────────────────────────────────────────
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ─── Helpers ──────────────────────────────────────────────────────────────────
function isValidSlug(slug) {
  return /^[a-z0-9]+(?:[-_][a-z0-9]+)*$/.test(slug);
}

function isValidUrl(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

// ─── API Routes ───────────────────────────────────────────────────────────────

// GET /api/links — Listar todos os links
app.get('/api/links', (req, res) => {
  try {
    const links = db.prepare(`
      SELECT id, slug, destination, clicks, redirect, created_at, updated_at
      FROM links
      ORDER BY created_at DESC
    `).all();
    res.json({ success: true, data: links });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Erro ao buscar links.' });
  }
});

// POST /api/links — Criar novo link
app.post('/api/links', (req, res) => {
  const { slug, destination, redirect = 302 } = req.body;

  if (!slug || !destination) {
    return res.status(400).json({ success: false, message: 'Slug e URL de destino são obrigatórios.' });
  }

  const cleanSlug = slug.trim().toLowerCase();

  if (!isValidSlug(cleanSlug)) {
    return res.status(400).json({
      success: false,
      message: 'Slug inválido. Use apenas letras minúsculas, números, hífens ou underscores.'
    });
  }

  if (!isValidUrl(destination)) {
    return res.status(400).json({ success: false, message: 'URL de destino inválida. Inclua http:// ou https://' });
  }

  const redirectCode = [301, 302].includes(Number(redirect)) ? Number(redirect) : 302;

  // Slugs reservados para não conflitar com rotas do sistema
  const reserved = ['api', 'public', 'admin', 'health', 'favicon.ico'];
  if (reserved.includes(cleanSlug)) {
    return res.status(400).json({ success: false, message: 'Este slug é reservado pelo sistema.' });
  }

  try {
    const stmt = db.prepare(`
      INSERT INTO links (slug, destination, redirect)
      VALUES (?, ?, ?)
    `);
    const result = stmt.run(cleanSlug, destination.trim(), redirectCode);
    const link = db.prepare('SELECT * FROM links WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json({ success: true, data: link });
  } catch (err) {
    if (err.message.includes('UNIQUE constraint failed')) {
      return res.status(409).json({ success: false, message: 'Este slug já está em uso. Escolha outro.' });
    }
    res.status(500).json({ success: false, message: 'Erro ao criar link.' });
  }
});

// PUT /api/links/:id — Editar link existente (apenas destino e tipo de redirect)
app.put('/api/links/:id', (req, res) => {
  const { id } = req.params;
  const { destination, redirect } = req.body;

  if (!destination) {
    return res.status(400).json({ success: false, message: 'URL de destino é obrigatória.' });
  }

  if (!isValidUrl(destination)) {
    return res.status(400).json({ success: false, message: 'URL de destino inválida. Inclua http:// ou https://' });
  }

  const redirectCode = [301, 302].includes(Number(redirect)) ? Number(redirect) : 302;

  try {
    const existing = db.prepare('SELECT id FROM links WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Link não encontrado.' });
    }

    db.prepare(`
      UPDATE links
      SET destination = ?, redirect = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(destination.trim(), redirectCode, id);

    const updated = db.prepare('SELECT * FROM links WHERE id = ?').get(id);
    res.json({ success: true, data: updated });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Erro ao atualizar link.' });
  }
});

// DELETE /api/links/:id — Remover link
app.delete('/api/links/:id', (req, res) => {
  const { id } = req.params;
  try {
    const existing = db.prepare('SELECT id FROM links WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Link não encontrado.' });
    }
    db.prepare('DELETE FROM links WHERE id = ?').run(id);
    res.json({ success: true, message: 'Link removido com sucesso.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Erro ao remover link.' });
  }
});

// GET /api/health — Health check
app.get('/api/health', (req, res) => {
  res.json({ success: true, status: 'ok', timestamp: new Date().toISOString() });
});

// ─── Rota de Redirecionamento ─────────────────────────────────────────────────
// IMPORTANTE: Esta rota deve vir DEPOIS das rotas da API
// O redirecionamento 301/302 garante compatibilidade com rastreadores do Facebook Ads
app.get('/:slug', (req, res) => {
  const { slug } = req.params;

  // Ignora requisições de arquivos estáticos
  if (slug.includes('.')) {
    return res.status(404).send('Not found');
  }

  try {
    const link = db.prepare('SELECT * FROM links WHERE slug = ?').get(slug);

    if (!link) {
      // Redireciona para o dashboard com mensagem de erro
      return res.redirect(302, `/?error=not_found&slug=${encodeURIComponent(slug)}`);
    }

    // Incrementa contador de cliques de forma atômica (thread-safe com SQLite WAL)
    db.prepare('UPDATE links SET clicks = clicks + 1 WHERE id = ?').run(link.id);

    // Headers para garantir compatibilidade com Facebook Ads e evitar cache indesejado
    // em redirecionamentos 302 (temporários)
    if (link.redirect === 302) {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
    }

    // Redireciona com o código HTTP correto (301 ou 302)
    res.redirect(link.redirect, link.destination);
  } catch (err) {
    res.status(500).send('Erro interno do servidor.');
  }
});

// ─── Fallback para o Dashboard ────────────────────────────────────────────────
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ─── Inicialização ────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`✅ URL Shortener rodando em http://localhost:${PORT}`);
  console.log(`📁 Banco de dados: ${DB_PATH}`);
});

module.exports = app;
