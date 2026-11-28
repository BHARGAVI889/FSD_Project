import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const {
  DB_HOST = 'localhost', DB_PORT = 3306, DB_USER = 'root', DB_PASSWORD = '',
  DB_NAME = 'festfinder', DB_SSL = 'false', JWT_SECRET = 'festfinder_secret', PORT = 5000,
} = process.env;

let pool;
const ssl = DB_SSL === 'true' ? { rejectUnauthorized: false } : undefined;

async function initDb() {
  try {
    const conn = await mysql.createConnection({
      host: DB_HOST, port: Number(DB_PORT), user: DB_USER, password: DB_PASSWORD, ssl,
    });
    await conn.query(`CREATE DATABASE IF NOT EXISTS \`${DB_NAME}\``);
    await conn.end();
  } catch (e) {
    console.log('Skipping CREATE DATABASE:', e.message);
  }

  pool = mysql.createPool({
    host: DB_HOST, port: Number(DB_PORT), user: DB_USER, password: DB_PASSWORD,
    database: DB_NAME, ssl, dateStrings: true, connectionLimit: 10,
  });

  await pool.query(`CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(150) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role ENUM('student','admin') NOT NULL DEFAULT 'student'
  )`);
  await pool.query(`CREATE TABLE IF NOT EXISTS events (
    id INT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(150) NOT NULL,
    description TEXT,
    college VARCHAR(150) NOT NULL,
    city VARCHAR(80) NOT NULL,
    venue VARCHAR(150),
    event_date DATE NOT NULL,
    category VARCHAR(50) DEFAULT 'Fest',
    fee INT DEFAULT 0
  )`);
  await pool.query(`CREATE TABLE IF NOT EXISTS registrations (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    event_id INT NOT NULL,
    registered_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uniq_reg (user_id, event_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
  )`);
  await pool.query(`CREATE TABLE IF NOT EXISTS nearby_areas (
    id INT AUTO_INCREMENT PRIMARY KEY,
    city VARCHAR(80) NOT NULL,
    nearby VARCHAR(80) NOT NULL
  )`);

  const [[{ c: userCount }]] = await pool.query('SELECT COUNT(*) AS c FROM users');
  if (userCount === 0) {
    const sHash = await bcrypt.hash('student123', 10);
    const aHash = await bcrypt.hash('admin123', 10);
    await pool.query('INSERT INTO users (name,email,password_hash,role) VALUES (?,?,?,?),(?,?,?,?)', [
      'Demo Student', 'student@example.com', sHash, 'student',
      'LBRCE Admin', 'admin.lbrce@example.com', aHash, 'admin',
    ]);
  }
  const [[{ c: evCount }]] = await pool.query('SELECT COUNT(*) AS c FROM events');
  if (evCount === 0) {
    await pool.query(
      'INSERT INTO events (title,description,college,city,venue,event_date,category,fee) VALUES ?',
      [[
        ['LBRCE Tech Fest 2026', 'Coding contests, paper presentations, robotics and project expo.', 'Lakireddy Bali Reddy College of Engineering', 'Mylavaram', 'Main Auditorium', '2026-12-18', 'Technical', 100],
        ['Cultural Carnival', 'Dance, music, drama and fashion show by students.', 'Lakireddy Bali Reddy College of Engineering', 'Mylavaram', 'Open Air Theatre', '2026-12-20', 'Cultural', 50],
        ['Hackathon 24', '24-hour team hackathon on real-world problems.', 'Vijayawada Institute of Technology', 'Vijayawada', 'CSE Block', '2026-12-12', 'Hackathon', 200],
        ['Civil Expo', 'Model making, structural design contest and quiz for civil students.', 'Andhra Loyola College', 'Vijayawada', 'Seminar Hall', '2027-01-08', 'Technical', 0],
        ['Sports Meet', 'Cricket, volleyball, kabaddi and athletics.', 'Vasireddy Venkatadri Institute', 'Agiripalli', 'College Ground', '2027-01-15', 'Sports', 30],
        ['RVRJC Youth Fest', 'Inter-college fest with technical and cultural events.', 'RVR & JC College of Engineering', 'Guntur', 'Convention Hall', '2026-12-28', 'Fest', 75],
        ['AI & Data Summit', 'Talks and workshops on AI, ML and data science.', 'KL University', 'Guntur', 'Seminar Block', '2027-01-22', 'Workshop', 150],
        ['Startup Pitch Day', 'Pitch your startup idea to mentors and investors.', 'JNTU Kakinada', 'Kakinada', 'Innovation Hub', '2027-02-05', 'Competition', 0],
      ]]
    );
  }
  const [[{ c: nCount }]] = await pool.query('SELECT COUNT(*) AS c FROM nearby_areas');
  if (nCount === 0) {
    await pool.query('INSERT INTO nearby_areas (city,nearby) VALUES ?', [[
      ['Vijayawada', 'Mylavaram'], ['Vijayawada', 'Agiripalli'],
      ['Mylavaram', 'Vijayawada'], ['Mylavaram', 'Agiripalli'],
      ['Agiripalli', 'Vijayawada'], ['Agiripalli', 'Mylavaram'],
      ['Guntur', 'Vijayawada'],
    ]]);
  }
}

const app = express();
app.use(cors());
app.use(express.json());

function readToken(req) {
  const h = req.headers.authorization || '';
  if (!h.startsWith('Bearer ')) return null;
  try { return jwt.verify(h.slice(7), JWT_SECRET); } catch { return null; }
}
function optionalAuth(req, _res, next) { req.user = readToken(req); next(); }
function auth(role) {
  return (req, res, next) => {
    const u = readToken(req);
    if (!u) return res.status(401).json({ message: 'Please login first.' });
    if (role && u.role !== role) return res.status(403).json({ message: 'Not allowed.' });
    req.user = u;
    next();
  };
}
const wrap = (fn) => (req, res) => fn(req, res).catch((e) => {
  console.error(e);
  res.status(500).json({ message: 'Server error: ' + e.message });
});

// ---------- Auth ----------
app.post('/api/auth/register', wrap(async (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password) return res.status(400).json({ message: 'All fields are required.' });
  const [ex] = await pool.query('SELECT id FROM users WHERE email=?', [email.toLowerCase()]);
  if (ex.length) return res.status(400).json({ message: 'Email already registered.' });
  const hash = await bcrypt.hash(password, 10);
  const [r] = await pool.query('INSERT INTO users (name,email,password_hash,role) VALUES (?,?,?,?)',
    [name, email.toLowerCase(), hash, 'student']);
  const user = { id: r.insertId, name, email: email.toLowerCase(), role: 'student' };
  res.json({ token: jwt.sign(user, JWT_SECRET, { expiresIn: '7d' }), user });
}));

app.post('/api/auth/login', wrap(async (req, res) => {
  const { email, password } = req.body;
  const [rows] = await pool.query('SELECT * FROM users WHERE email=?', [(email || '').toLowerCase()]);
  if (!rows.length || !(await bcrypt.compare(password || '', rows[0].password_hash))) {
    return res.status(401).json({ message: 'Wrong email or password.' });
  }
  const u = rows[0];
  const user = { id: u.id, name: u.name, email: u.email, role: u.role };
  res.json({ token: jwt.sign(user, JWT_SECRET, { expiresIn: '7d' }), user });
}));

// ---------- Events ----------
app.get('/api/cities', wrap(async (_req, res) => {
  const [rows] = await pool.query('SELECT DISTINCT city FROM events ORDER BY city');
  res.json(rows.map((r) => r.city));
}));

app.get('/api/events', optionalAuth, wrap(async (req, res) => {
  const { city = '', q = '' } = req.query;
  const uid = req.user ? req.user.id : 0;
  let sql = `SELECT e.id, e.title, e.description, e.college, e.city, e.venue,
      e.event_date, e.category, e.fee,
      (SELECT COUNT(*) FROM registrations r WHERE r.event_id=e.id) AS registered_count,
      EXISTS(SELECT 1 FROM registrations r WHERE r.event_id=e.id AND r.user_id=?) AS is_registered
    FROM events e WHERE 1=1`;
  const params = [uid];
  if (city) {
    sql += ' AND (e.city = ? OR e.city IN (SELECT nearby FROM nearby_areas WHERE city = ?))';
    params.push(city, city);
  }
  if (q) {
    sql += ' AND (e.title LIKE ? OR e.college LIKE ? OR e.category LIKE ?)';
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }
  sql += ' ORDER BY e.event_date';
  const [rows] = await pool.query(sql, params);
  res.json(rows.map((r) => ({ ...r, is_registered: !!r.is_registered })));
}));

app.post('/api/events', auth('admin'), wrap(async (req, res) => {
  const { title, description, college, city, venue, event_date, category, fee } = req.body;
  if (!title || !college || !city || !event_date) {
    return res.status(400).json({ message: 'Title, college, city and date are required.' });
  }
  await pool.query(
    'INSERT INTO events (title,description,college,city,venue,event_date,category,fee) VALUES (?,?,?,?,?,?,?,?)',
    [title, description || '', college, city, venue || '', event_date, category || 'Fest', Number(fee) || 0]);
  res.json({ message: 'Event created.' });
}));

app.delete('/api/events/:id', auth('admin'), wrap(async (req, res) => {
  await pool.query('DELETE FROM events WHERE id=?', [req.params.id]);
  res.json({ message: 'Event deleted.' });
}));

app.get('/api/events/:id/registrations', auth('admin'), wrap(async (req, res) => {
  const [rows] = await pool.query(
    `SELECT u.name, u.email, r.registered_at FROM registrations r
     JOIN users u ON u.id=r.user_id WHERE r.event_id=? ORDER BY r.registered_at`, [req.params.id]);
  res.json(rows);
}));

// ---------- Student registration ----------
app.post('/api/events/:id/register', auth('student'), wrap(async (req, res) => {
  try {
    await pool.query('INSERT INTO registrations (user_id,event_id) VALUES (?,?)', [req.user.id, req.params.id]);
    res.json({ message: 'Registered successfully.' });
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') return res.status(400).json({ message: 'Already registered.' });
    throw e;
  }
}));

app.delete('/api/events/:id/register', auth('student'), wrap(async (req, res) => {
  await pool.query('DELETE FROM registrations WHERE user_id=? AND event_id=?', [req.user.id, req.params.id]);
  res.json({ message: 'Registration cancelled.' });
}));

app.get('/api/my-registrations', auth('student'), wrap(async (req, res) => {
  const [rows] = await pool.query(
    `SELECT e.id, e.title, e.college, e.city, e.venue, e.event_date, e.category, e.fee
     FROM registrations r JOIN events e ON e.id=r.event_id
     WHERE r.user_id=? ORDER BY e.event_date`, [req.user.id]);
  res.json(rows);
}));

const dist = path.join(__dirname, '../client/dist');
app.use(express.static(dist));
app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));

initDb()
  .then(() => app.listen(PORT, () => {
    console.log('MySQL connected, database ready.');
    console.log(`FestFinder server running on http://localhost:${PORT}`);
  }))
  .catch((e) => {
    console.error('MySQL connection failed:', e.message);
    console.error('Check DB_PASSWORD and DB_USER in server/.env and that MySQL is running.');
    process.exit(1);
  });
