// Browser-only data layer used for the GitHub Pages version (no server, no database).
const KEY = 'ff_db_v1';

const seed = () => ({
  users: [
    { id: 1, name: 'Demo Student', email: 'student@example.com', password: 'student123', role: 'student' },
    { id: 2, name: 'LBRCE Admin', email: 'admin.lbrce@example.com', password: 'admin123', role: 'admin' },
  ],
  events: [
    { id: 1, title: 'LBRCE Tech Fest 2026', description: 'Coding contests, paper presentations, robotics and project expo.', college: 'Lakireddy Bali Reddy College of Engineering', city: 'Mylavaram', venue: 'Main Auditorium', event_date: '2026-12-18', category: 'Technical', fee: 100 },
    { id: 2, title: 'Cultural Carnival', description: 'Dance, music, drama and fashion show by students.', college: 'Lakireddy Bali Reddy College of Engineering', city: 'Mylavaram', venue: 'Open Air Theatre', event_date: '2026-12-20', category: 'Cultural', fee: 50 },
    { id: 3, title: 'Hackathon 24', description: '24-hour team hackathon on real-world problems.', college: 'Vijayawada Institute of Technology', city: 'Vijayawada', venue: 'CSE Block', event_date: '2026-12-12', category: 'Hackathon', fee: 200 },
    { id: 4, title: 'Civil Expo', description: 'Model making, structural design contest and quiz for civil students.', college: 'Andhra Loyola College', city: 'Vijayawada', venue: 'Seminar Hall', event_date: '2027-01-08', category: 'Technical', fee: 0 },
    { id: 5, title: 'Sports Meet', description: 'Cricket, volleyball, kabaddi and athletics.', college: 'Vasireddy Venkatadri Institute', city: 'Agiripalli', venue: 'College Ground', event_date: '2027-01-15', category: 'Sports', fee: 30 },
    { id: 6, title: 'RVRJC Youth Fest', description: 'Inter-college fest with technical and cultural events.', college: 'RVR & JC College of Engineering', city: 'Guntur', venue: 'Convention Hall', event_date: '2026-12-28', category: 'Fest', fee: 75 },
    { id: 7, title: 'AI & Data Summit', description: 'Talks and workshops on AI, ML and data science.', college: 'KL University', city: 'Guntur', venue: 'Seminar Block', event_date: '2027-01-22', category: 'Workshop', fee: 150 },
    { id: 8, title: 'Startup Pitch Day', description: 'Pitch your startup idea to mentors and investors.', college: 'JNTU Kakinada', city: 'Kakinada', venue: 'Innovation Hub', event_date: '2027-02-05', category: 'Competition', fee: 0 },
  ],
  regs: [],
  nearby: [
    { city: 'Vijayawada', nearby: 'Mylavaram' }, { city: 'Vijayawada', nearby: 'Agiripalli' },
    { city: 'Mylavaram', nearby: 'Vijayawada' }, { city: 'Mylavaram', nearby: 'Agiripalli' },
    { city: 'Agiripalli', nearby: 'Vijayawada' }, { city: 'Agiripalli', nearby: 'Mylavaram' },
    { city: 'Guntur', nearby: 'Vijayawada' },
  ],
  next: { user: 3, event: 9, reg: 1 },
});

function save(db) { localStorage.setItem(KEY, JSON.stringify(db)); }
function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (d && d.users && d.events) return d;
  } catch { /* ignore */ }
  const d = seed();
  save(d);
  return d;
}
function fail(msg) { throw new Error(msg); }
const safe = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role });

export async function localApi(path, method = 'GET', body = {}) {
  const db = load();
  const [p, qs] = path.split('?');
  const q = new URLSearchParams(qs || '');
  const token = localStorage.getItem('ff_token') || '';
  const user = token.startsWith('local-') ? db.users.find((u) => u.id === Number(token.slice(6))) : null;
  const need = (role) => {
    if (!user) fail('Please login first.');
    if (role && user.role !== role) fail('Not allowed.');
  };
  body = body || {};

  if (p === '/auth/login' && method === 'POST') {
    const u = db.users.find((x) => x.email === (body.email || '').toLowerCase() && x.password === body.password);
    if (!u) fail('Wrong email or password.');
    return { token: 'local-' + u.id, user: safe(u) };
  }
  if (p === '/auth/register' && method === 'POST') {
    if (!body.name || !body.email || !body.password) fail('All fields are required.');
    const email = body.email.toLowerCase();
    if (db.users.some((x) => x.email === email)) fail('Email already registered.');
    const u = { id: db.next.user++, name: body.name, email, password: body.password, role: 'student' };
    db.users.push(u);
    save(db);
    return { token: 'local-' + u.id, user: safe(u) };
  }
  if (p === '/cities') return [...new Set(db.events.map((e) => e.city))].sort();

  if (p === '/events' && method === 'GET') {
    const city = q.get('city') || '';
    const s = (q.get('q') || '').toLowerCase();
    const near = db.nearby.filter((n) => n.city === city).map((n) => n.nearby);
    return db.events
      .filter((e) => (!city || e.city === city || near.includes(e.city))
        && (!s || [e.title, e.college, e.category].some((f) => (f || '').toLowerCase().includes(s))))
      .sort((a, b) => a.event_date.localeCompare(b.event_date))
      .map((e) => ({
        ...e,
        registered_count: db.regs.filter((r) => r.event_id === e.id).length,
        is_registered: !!user && db.regs.some((r) => r.event_id === e.id && r.user_id === user.id),
      }));
  }
  if (p === '/events' && method === 'POST') {
    need('admin');
    const { title, description, college, city, venue, event_date, category, fee } = body;
    if (!title || !college || !city || !event_date) fail('Title, college, city and date are required.');
    db.events.push({
      id: db.next.event++, title, description: description || '', college, city,
      venue: venue || '', event_date, category: category || 'Fest', fee: Number(fee) || 0,
    });
    save(db);
    return { message: 'Event created.' };
  }

  let m;
  if ((m = p.match(/^\/events\/(\d+)\/registrations$/)) && method === 'GET') {
    need('admin');
    const id = Number(m[1]);
    return db.regs.filter((r) => r.event_id === id).map((r) => {
      const u = db.users.find((x) => x.id === r.user_id) || {};
      return { name: u.name, email: u.email, registered_at: r.registered_at };
    });
  }
  if ((m = p.match(/^\/events\/(\d+)\/register$/))) {
    need('student');
    const id = Number(m[1]);
    if (method === 'POST') {
      if (db.regs.some((r) => r.event_id === id && r.user_id === user.id)) fail('Already registered.');
      db.regs.push({ id: db.next.reg++, user_id: user.id, event_id: id, registered_at: new Date().toLocaleString() });
      save(db);
      return { message: 'Registered successfully.' };
    }
    if (method === 'DELETE') {
      db.regs = db.regs.filter((r) => !(r.event_id === id && r.user_id === user.id));
      save(db);
      return { message: 'Registration cancelled.' };
    }
  }
  if ((m = p.match(/^\/events\/(\d+)$/)) && method === 'DELETE') {
    need('admin');
    const id = Number(m[1]);
    db.events = db.events.filter((e) => e.id !== id);
    db.regs = db.regs.filter((r) => r.event_id !== id);
    save(db);
    return { message: 'Event deleted.' };
  }
  if (p === '/my-registrations') {
    need('student');
    return db.regs.filter((r) => r.user_id === user.id)
      .map((r) => db.events.find((e) => e.id === r.event_id)).filter(Boolean)
      .sort((a, b) => a.event_date.localeCompare(b.event_date));
  }
  fail('Not found.');
}
