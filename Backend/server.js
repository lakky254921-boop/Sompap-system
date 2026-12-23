const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');

const app = express();
app.use(cors());
app.use(express.json());

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME || 'helpdesk',
  port: parseInt(process.env.DB_PORT || '5432', 10),
  connectionTimeoutMillis: 3000,
});

pool.on('error', (err) => console.error('Unexpected DB pool error:', err.message));

const CATEGORIES = ['Hardware', 'Network', 'Software'];
const PRIORITIES = ['Low', 'Medium', 'High'];
const STATUSES = ['Pending', 'In Progress', 'Resolved'];

async function initDb(retries = 20, delayMs = 3000) {
  const adminUser = process.env.ADMIN_USER || 'admin';
  const adminPass = process.env.ADMIN_PASSWORD || 'admin123';

  for (let i = 1; i <= retries; i++) {
    try {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS tickets (
          id SERIAL PRIMARY KEY,
          title VARCHAR(255) NOT NULL,
          category VARCHAR(50) NOT NULL,
          description TEXT,
          priority VARCHAR(20) DEFAULT 'Medium',
          status VARCHAR(20) DEFAULT 'Pending',
          created_by VARCHAR(50) DEFAULT 'user1',
          resolution_note TEXT,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
      `);

      // เพิ่มคอลัมน์ใหม่ให้ตารางเดิม (กรณีมีข้อมูลเก่าอยู่ใน PVC)
      await pool.query(`
        ALTER TABLE tickets ADD COLUMN IF NOT EXISTS created_by VARCHAR(50) DEFAULT 'user1'
      `);
      await pool.query(`
        ALTER TABLE tickets ADD COLUMN IF NOT EXISTS resolution_note TEXT
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS users (
          id SERIAL PRIMARY KEY,
          username VARCHAR(50) UNIQUE NOT NULL,
          password VARCHAR(255) NOT NULL,
          role VARCHAR(20) NOT NULL
        )
      `);

      await pool.query(
        `INSERT INTO users (username, password, role)
         VALUES 
           ($1, $2, 'admin'),
           ('user1', 'user123', 'user'),
           ('user2', 'user123', 'user'),
           ('user', 'user123', 'user')
         ON CONFLICT (username) DO NOTHING`,
        [adminUser, adminPass]
      );

      console.log('Database & Users (admin, user1, user2) initialised');
      return;
    } catch (err) {
      console.error(`DB init failed (${i}/${retries}): ${err.message}`);
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
}

const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);

// Health Checks
app.get('/healthz', (req, res) => res.status(200).send('OK'));
app.get('/readyz', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.status(200).send('Ready');
  } catch (err) {
    res.status(503).send('DB Not Ready');
  }
});

// Login
app.post('/api/login', wrap(async (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) {
    return res.status(400).json({ error: 'กรุณากรอกชื่อผู้ใช้และรหัสผ่าน' });
  }

  const result = await pool.query(
    'SELECT username, role FROM users WHERE username = $1 AND password = $2',
    [username.trim(), password]
  );

  if (result.rows.length === 0) {
    return res.status(401).json({ error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });
  }

  res.json(result.rows[0]);
}));

// Action 1: สร้างคำร้องแจ้งซ่อม (POST)
app.post('/api/tickets', wrap(async (req, res) => {
  const { title, category, description, priority, created_by } = req.body || {};

  if (typeof title !== 'string' || !title.trim() || title.length > 255) {
    return res.status(400).json({ error: 'title is required (max 255 characters)' });
  }
  if (!CATEGORIES.includes(category)) {
    return res.status(400).json({ error: `category must be one of: ${CATEGORIES.join(', ')}` });
  }
  const prio = priority || 'Medium';
  if (!PRIORITIES.includes(prio)) {
    return res.status(400).json({ error: `priority must be one of: ${PRIORITIES.join(', ')}` });
  }

  const owner = (typeof created_by === 'string' && created_by.trim()) ? created_by.trim() : 'user1';

  const result = await pool.query(
    'INSERT INTO tickets (title, category, description, priority, created_by) VALUES ($1, $2, $3, $4, $5) RETURNING *',
    [title.trim(), category, description || null, prio, owner]
  );
  res.status(201).json(result.rows[0]);
}));

// Action 2: ดึงรายการคำร้องทั้งหมด (GET)
app.get('/api/tickets', wrap(async (req, res) => {
  const result = await pool.query('SELECT * FROM tickets ORDER BY created_at DESC, id DESC');
  res.json(result.rows);
}));

// Action 3 & ข้อ 13: อัปเดตสถานะและหมายเหตุการซ่อม (PATCH - เฉพาะ Admin)
app.patch('/api/tickets/:id', wrap(async (req, res) => {
  const role = req.headers['x-user-role'];
  if (role !== 'admin') {
    return res.status(403).json({ error: 'เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่แก้ไขได้' });
  }

  const id = parseInt(req.params.id, 10);
  const { status, resolution_note } = req.body || {};

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'invalid ticket id' });
  }

  const updates = [];
  const values = [];

  if (status !== undefined) {
    if (!STATUSES.includes(status)) {
      return res.status(400).json({ error: `status must be one of: ${STATUSES.join(', ')}` });
    }
    values.push(status);
    updates.push(`status = $${values.length}`);
  }

  if (resolution_note !== undefined) {
    const cleanNote = typeof resolution_note === 'string' ? resolution_note.trim() : '';
    values.push(cleanNote || null);
    updates.push(`resolution_note = $${values.length}`);
  }

  if (updates.length === 0) {
    return res.status(400).json({ error: 'no fields to update' });
  }

  values.push(id);
  const result = await pool.query(
    `UPDATE tickets SET ${updates.join(', ')} WHERE id = $${values.length} RETURNING *`,
    values
  );

  if (result.rows.length === 0) {
    return res.status(404).json({ error: 'ticket not found' });
  }
  res.json(result.rows[0]);
}));

// Action 4 & ข้อ 12: ลบ/ยกเลิกคำร้อง (Admin ลบได้ทุกใบ, User ยกเลิกได้เฉพาะใบ Pending ของตัวเอง)
app.delete('/api/tickets/:id', wrap(async (req, res) => {
  const role = req.headers['x-user-role'];
  const username = (req.headers['x-user-name'] || '').toString().trim();
  const id = parseInt(req.params.id, 10);

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'invalid ticket id' });
  }

  if (role === 'admin') {
    const result = await pool.query('DELETE FROM tickets WHERE id = $1 RETURNING id', [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'ticket not found' });
    }
    return res.json({ deletedId: result.rows[0].id });
  }

  if (role === 'user' && username) {
    const check = await pool.query('SELECT id, status, created_by FROM tickets WHERE id = $1', [id]);
    if (check.rows.length === 0) {
      return res.status(404).json({ error: 'ไม่พบคำร้องนี้' });
    }

    const ticket = check.rows[0];
    if ((ticket.created_by || 'user1') !== username) {
      return res.status(403).json({ error: 'คุณยกเลิกได้เฉพาะคำร้องของตัวเองเท่านั้น' });
    }
    if ((ticket.status || '').trim() !== 'Pending') {
      return res.status(400).json({ error: 'ยกเลิกได้เฉพาะคำร้องที่ยังเป็นสถานะ Pending เท่านั้น' });
    }

    await pool.query('DELETE FROM tickets WHERE id = $1', [id]);
    return res.json({ deletedId: id, cancelled: true });
  }

  return res.status(403).json({ error: 'คุณไม่มีสิทธิ์ลบหรือยกเลิกคำร้องนี้' });
}));

app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'invalid JSON body' });
  }
  console.error(err);
  res.status(500).json({ error: 'internal server error' });
});

const server = app.listen(3000, () => {
  console.log('Backend running on port 3000');
  initDb();
});

function shutdown(signal) {
  console.log(`${signal} received, shutting down`);
  server.close(async () => {
    await pool.end().catch(() => {});
    process.exit(0);
  });
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));