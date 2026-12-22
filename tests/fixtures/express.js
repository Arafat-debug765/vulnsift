// Deliberately vulnerable. "ruleid: X" = X must fire on the next line.
// Any finding on a line without an annotation fails the test.
const { exec } = require('child_process');
const jwt = require('jsonwebtoken');
const db = require('./db');
const app = require('express')();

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
module.exports = { app, count };
