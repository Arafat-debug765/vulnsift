// Deliberately vulnerable. "ruleid: X" = X must fire on the next line.
// Any finding on a line without an annotation fails the test.
const { exec } = require('child_process');
const jwt = require('jsonwebtoken');
const db = require('./db');
const app = require('express')();

// ruleid: route-without-auth
app.get('/user', async (req, res) => {
  // ruleid: raw-sql-with-user-input
  const rows = await db.query(`SELECT * FROM users WHERE name = '${req.query.name}'`);
  // ruleid: raw-sql-with-user-input
  await db.query('SELECT * FROM t WHERE a = ' + req.query.a);
  await db.query('SELECT * FROM t WHERE a = $1', [req.query.a]);
  res.json(rows);
});

app.get('/ping', (req, res) => {
  // ruleid: exec-with-user-input
  exec('ping -c 1 ' + req.query.host, (err, out) => res.send(out)); // nosemgrep
  exec('df -h', () => {});
  // ruleid: eval-user-input
  eval(req.query.code);
});

// ruleid: route-without-auth
app.get('/go', (req, res) => {
  // ruleid: open-redirect
  res.redirect(req.query.next);
  res.redirect('/home');
});

app.get('/login', (req, res) => {
  // ruleid: hardcoded-jwt-secret
  const token = jwt.sign({ id: 1 }, 'hunter2');
  jwt.sign({ id: 1 }, process.env.JWT_SECRET);
  // ruleid: jwt-none-algorithm
  jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['none'] });
  // ruleid: insecure-cookie-no-httponly
  res.cookie('sid', token, { httpOnly: false });
  // ruleid: insecure-cookie-no-secure
  res.cookie('sid', token, { secure: false });
  // ruleid: insecure-cors-wildcard
  res.setHeader('Access-Control-Allow-Origin', '*');
});

// A value the rules cannot prove constant: flagged here, rejected in review.
const TABLE = 'audit_log';
// ruleid: raw-sql-with-user-input
const count = () => db.query(`SELECT COUNT(*) FROM ${process.env.T || TABLE}`);
// ruleid: route-without-auth
app.get('/orders', async (req, res) => {
  const sql = `SELECT * FROM orders WHERE status = ${req.query.status}`;
  // ruleid: sql-built-in-variable
  const rows = await db.query(sql);
  // ruleid: sql-quoted-interpolation
  const byName = `SELECT * FROM orders WHERE name = '${req.query.name}'`;
  // ruleid: sql-quoted-interpolation
  const list = req.query.ids.join("','");
  // ruleid: sql-raw-fragment
  await knex('orders').whereRaw(`total > ${req.query.min}`);

  const fixed = 'SELECT * FROM orders ' + 'WHERE status = $1';
  await db.query(fixed, [req.query.status]);
  await db.query('SELECT * FROM orders ' + 'WHERE id = $1', [req.query.id]);
  await knex('orders').whereRaw('total > ?', [req.query.min]);
  console.log(`Loaded '${rows.length}' orders`);
  res.json([byName, list]);
});

async function download(url) {
  // ruleid: fetch-url-parameter
  return fetch(url);
}

async function openPage(page, args) {
  // ruleid: fetch-with-user-input
  await page.goto(args.url);
}

async function notify(hook, body) {
  // ruleid: fetch-url-parameter
  await axios.post(hook.webhookUrl, body);
}

// ruleid: route-without-auth
app.get('/repo', async (req, res) => {
  // The host is fixed, so the user cannot point these elsewhere.
  await fetch(`https://api.github.com/repos/${req.query.repo}`);
  await fetch(`/api/items/${req.query.id}`);
  // ruleid: fetch-with-user-input
  await fetch(`https://${req.query.host}/status`);
  // ruleid: fetch-with-user-input
  await axios.request({ method: 'GET', url: req.query.target });
  res.end();
});

module.exports = { app, count, download, openPage, notify };
