import React, { useEffect, useState, useCallback } from 'react';
import { localApi } from './localApi.js';

const STATIC = import.meta.env.VITE_STATIC === 'true';

async function api(path, method = 'GET', body) {
  if (STATIC) return localApi(path, method, body);
  const token = localStorage.getItem('ff_token');
  const res = await fetch('/api' + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  }).catch(() => null);
  if (!res) throw new Error('Cannot reach the server. Is the server terminal running?');
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || 'Something went wrong.');
  return data;
}

/* ---------------- Navbar ---------------- */
function Navbar({ user, go, logout }) {
  return (
    <div className="navbar">
      <div className="logo" onClick={() => go(user ? (user.role === 'admin' ? 'admin' : 'student') : 'home')}>
        Fest<span>Finder</span>
      </div>
      <div className="nav-right">
        {user ? (
          <>
            <span className="hi">Hi, {user.name} ({user.role})</span>
            <button className="btn btn-orange btn-sm" onClick={logout}>Logout</button>
          </>
        ) : (
          <>
            <button className="btn btn-outline btn-sm" onClick={() => go('login')}>Login</button>
            <button className="btn btn-orange btn-sm" onClick={() => go('register')}>Register</button>
          </>
        )}
      </div>
    </div>
  );
}

/* ---------------- Home ---------------- */
function Home({ go }) {
  return (
    <>
      <div className="hero">
        <h1>Find the Best College Fests Near You</h1>
        <p>Discover technical, cultural and sports events in your city and nearby areas. Register in one click.</p>
        <button className="btn btn-orange" onClick={() => go('register')}>Get Started</button>
        <button className="btn btn-outline" onClick={() => go('login')}>Login</button>
      </div>
      <div className="features">
        <div className="feature"><div className="icon">📍</div><h3>City Search</h3><p>Choose your city and see events there plus nearby areas.</p></div>
        <div className="feature"><div className="icon">📝</div><h3>Easy Registration</h3><p>Register for an event or cancel anytime.</p></div>
        <div className="feature"><div className="icon">🛠️</div><h3>Admin Dashboard</h3><p>Admins create events and see who registered.</p></div>
      </div>
    </>
  );
}

/* ---------------- Login / Register ---------------- */
function Auth({ mode, go, onAuth }) {
  const isLogin = mode === 'login';
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      const data = await api(isLogin ? '/auth/login' : '/auth/register', 'POST', form);
      onAuth(data);
    } catch (err) { setError(err.message); }
    setBusy(false);
  }

  return (
    <div className="auth-wrap">
      <form className="card auth-card" onSubmit={submit}>
        <h2>{isLogin ? 'Login' : 'Student Registration'}</h2>
        {error && <div className="msg-error">{error}</div>}
        {!isLogin && (
          <div className="field"><label>Full Name</label><input value={form.name} onChange={set('name')} required /></div>
        )}
        <div className="field"><label>Email</label><input type="email" value={form.email} onChange={set('email')} required /></div>
        <div className="field"><label>Password</label><input type="password" value={form.password} onChange={set('password')} required /></div>
        <button className="btn btn-orange" style={{ width: '100%' }} disabled={busy}>
          {busy ? 'Please wait...' : isLogin ? 'Login' : 'Register'}
        </button>
        <p style={{ textAlign: 'center' }}>
          {isLogin ? 'New student? ' : 'Already have an account? '}
          <span className="link" onClick={() => go(isLogin ? 'register' : 'login')}>
            {isLogin ? 'Register here' : 'Login'}
          </span>
        </p>
        {isLogin && (
          <div className="demo">
            <b>Demo logins</b><br />
            Student: student@example.com / student123<br />
            Admin: admin.lbrce@example.com / admin123
          </div>
        )}
      </form>
    </div>
  );
}

/* ---------------- Event card ---------------- */
function EventCard({ ev, selectedCity, children }) {
  const isNear = selectedCity && ev.city !== selectedCity;
  return (
    <div className="event">
      <div className="event-head">
        <h3>{ev.title}</h3>
        <small>{ev.college}</small>
      </div>
      <div className="event-body">
        <span className="badge">{ev.category}</span>
        {isNear && <span className="badge near">Nearby</span>}
        <p>{ev.description}</p>
        <div className="meta">
          📍 {ev.venue ? ev.venue + ', ' : ''}{ev.city}<br />
          📅 {ev.event_date}<br />
          💰 {ev.fee > 0 ? '₹' + ev.fee : 'Free'}
          {ev.registered_count !== undefined && <><br />👥 {ev.registered_count} registered</>}
        </div>
      </div>
      <div className="event-foot">{children}</div>
    </div>
  );
}

/* ---------------- Student ---------------- */
function Student() {
  const [tab, setTab] = useState('events');
  const [cities, setCities] = useState([]);
  const [city, setCity] = useState('');
  const [q, setQ] = useState('');
  const [events, setEvents] = useState([]);
  const [mine, setMine] = useState([]);
  const [msg, setMsg] = useState({ type: '', text: '' });

  const loadEvents = useCallback(async () => {
    try {
      const data = await api(`/events?city=${encodeURIComponent(city)}&q=${encodeURIComponent(q)}`);
      setEvents(data);
    } catch (e) { setMsg({ type: 'error', text: e.message }); }
  }, [city, q]);

  const loadMine = useCallback(async () => {
    try { setMine(await api('/my-registrations')); }
    catch (e) { setMsg({ type: 'error', text: e.message }); }
  }, []);

  useEffect(() => { api('/cities').then(setCities).catch(() => {}); }, []);
  useEffect(() => { loadEvents(); }, [loadEvents]);
  useEffect(() => { if (tab === 'mine') loadMine(); }, [tab, loadMine]);

  async function act(id, method) {
    try {
      const r = await api(`/events/${id}/register`, method);
      setMsg({ type: 'ok', text: r.message });
      loadEvents(); if (tab === 'mine') loadMine();
    } catch (e) { setMsg({ type: 'error', text: e.message }); }
  }

  return (
    <div className="page">
      <h2>Student Dashboard</h2>
      <div className="tabs">
        <button className={'tab' + (tab === 'events' ? ' active' : '')} onClick={() => setTab('events')}>Find Events</button>
        <button className={'tab' + (tab === 'mine' ? ' active' : '')} onClick={() => setTab('mine')}>My Registrations</button>
      </div>
      {msg.text && <div className={msg.type === 'ok' ? 'msg-ok' : 'msg-error'}>{msg.text}</div>}

      {tab === 'events' && (
        <>
          <div className="toolbar">
            <select value={city} onChange={(e) => setCity(e.target.value)}>
              <option value="">All cities</option>
              {cities.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <input placeholder="Search by event, college or category..." value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          {events.length === 0 ? <div className="empty">No events found.</div> : (
            <div className="grid">
              {events.map((ev) => (
                <EventCard key={ev.id} ev={ev} selectedCity={city}>
                  {ev.is_registered
                    ? <><span style={{ color: '#16a34a', fontWeight: 700 }}>✔ Registered</span>
                        <button className="btn btn-red btn-sm" onClick={() => act(ev.id, 'DELETE')}>Cancel</button></>
                    : <button className="btn btn-orange btn-sm" onClick={() => act(ev.id, 'POST')}>Register</button>}
                </EventCard>
              ))}
            </div>
          )}
        </>
      )}

      {tab === 'mine' && (
        mine.length === 0 ? <div className="empty">You have not registered for any event yet.</div> : (
          <div className="grid">
            {mine.map((ev) => (
              <EventCard key={ev.id} ev={ev}>
                <button className="btn btn-red btn-sm" onClick={() => act(ev.id, 'DELETE')}>Cancel Registration</button>
              </EventCard>
            ))}
          </div>
        )
      )}
    </div>
  );
}

/* ---------------- Admin ---------------- */
const emptyForm = { title: '', description: '', college: '', city: '', venue: '', event_date: '', category: 'Technical', fee: 0 };

function Admin() {
  const [events, setEvents] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [msg, setMsg] = useState({ type: '', text: '' });
  const [viewing, setViewing] = useState(null);
  const [regs, setRegs] = useState([]);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const load = useCallback(async () => {
    try { setEvents(await api('/events')); }
    catch (e) { setMsg({ type: 'error', text: e.message }); }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function create(e) {
    e.preventDefault();
    try {
      const r = await api('/events', 'POST', form);
      setMsg({ type: 'ok', text: r.message });
      setForm(emptyForm); load();
    } catch (err) { setMsg({ type: 'error', text: err.message }); }
  }
  async function remove(id) {
    if (!window.confirm('Delete this event?')) return;
    try { await api('/events/' + id, 'DELETE'); setViewing(null); load(); }
    catch (err) { setMsg({ type: 'error', text: err.message }); }
  }
  async function view(ev) {
    try { setRegs(await api(`/events/${ev.id}/registrations`)); setViewing(ev); }
    catch (err) { setMsg({ type: 'error', text: err.message }); }
  }

  return (
    <div className="page">
      <h2>Admin Dashboard</h2>
      {msg.text && <div className={msg.type === 'ok' ? 'msg-ok' : 'msg-error'}>{msg.text}</div>}

      <form className="card" onSubmit={create} style={{ marginBottom: 28 }}>
        <h3 style={{ marginTop: 0, color: 'var(--indigo)' }}>Create New Event</h3>
        <div className="form-grid">
          <div className="field"><label>Event Title</label><input value={form.title} onChange={set('title')} required /></div>
          <div className="field"><label>College</label><input value={form.college} onChange={set('college')} required /></div>
          <div className="field"><label>City</label><input value={form.city} onChange={set('city')} required /></div>
          <div className="field"><label>Venue</label><input value={form.venue} onChange={set('venue')} /></div>
          <div className="field"><label>Date</label><input type="date" value={form.event_date} onChange={set('event_date')} required /></div>
          <div className="field"><label>Category</label>
            <select value={form.category} onChange={set('category')}>
              {['Technical', 'Cultural', 'Sports', 'Hackathon', 'Workshop', 'Competition', 'Fest'].map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
          <div className="field"><label>Fee (₹)</label><input type="number" min="0" value={form.fee} onChange={set('fee')} /></div>
        </div>
        <div className="field"><label>Description</label><textarea rows="3" value={form.description} onChange={set('description')} /></div>
        <button className="btn btn-orange">Create Event</button>
      </form>

      <div className="card">
        <h3 style={{ marginTop: 0, color: 'var(--indigo)' }}>All Events</h3>
        <div style={{ overflowX: 'auto' }}>
          <table>
            <thead><tr><th>Title</th><th>College</th><th>City</th><th>Date</th><th>Registered</th><th>Actions</th></tr></thead>
            <tbody>
              {events.map((ev) => (
                <tr key={ev.id}>
                  <td>{ev.title}</td><td>{ev.college}</td><td>{ev.city}</td><td>{ev.event_date}</td>
                  <td>{ev.registered_count}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <button className="btn btn-violet btn-sm" onClick={() => view(ev)}>View Registrations</button>{' '}
                    <button className="btn btn-red btn-sm" onClick={() => remove(ev.id)}>Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {viewing && (
        <div className="card" style={{ marginTop: 24 }}>
          <h3 style={{ marginTop: 0, color: 'var(--indigo)' }}>Registrations: {viewing.title}</h3>
          {regs.length === 0 ? <div className="empty">No one has registered yet.</div> : (
            <table>
              <thead><tr><th>#</th><th>Name</th><th>Email</th><th>Registered at</th></tr></thead>
              <tbody>
                {regs.map((r, i) => <tr key={i}><td>{i + 1}</td><td>{r.name}</td><td>{r.email}</td><td>{r.registered_at}</td></tr>)}
              </tbody>
            </table>
          )}
          <button className="btn btn-gray btn-sm" style={{ marginTop: 12 }} onClick={() => setViewing(null)}>Close</button>
        </div>
      )}
    </div>
  );
}

/* ---------------- App ---------------- */
export default function App() {
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('ff_user')); } catch { return null; }
  });
  const [page, setPage] = useState(user ? (user.role === 'admin' ? 'admin' : 'student') : 'home');

  function onAuth({ token, user }) {
    localStorage.setItem('ff_token', token);
    localStorage.setItem('ff_user', JSON.stringify(user));
    setUser(user);
    setPage(user.role === 'admin' ? 'admin' : 'student');
  }
  function logout() {
    localStorage.removeItem('ff_token');
    localStorage.removeItem('ff_user');
    setUser(null); setPage('home');
  }

  let view;
  if (user && page === 'admin' && user.role === 'admin') view = <Admin />;
  else if (user && user.role === 'student' && (page === 'student' || page === 'admin')) view = <Student />;
  else if (page === 'login' || page === 'register') view = <Auth mode={page} go={setPage} onAuth={onAuth} />;
  else view = <Home go={setPage} />;

  return (
    <>
      <Navbar user={user} go={setPage} logout={logout} />
      {view}
      <div className="footer">FestFinder · College Event Manager · React + Node.js + Express + MySQL{STATIC ? ' (online demo mode)' : ''}</div>
    </>
  );
}
