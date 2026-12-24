// Deliberately vulnerable. See express.js for the annotation format.
import open from 'open';

// ruleid: hardcoded-secret-fallback
const SECRET = process.env.SESSION_SECRET || 'change-me-please';
const port = process.env.PORT || '3000-default';

// ruleid: insecure-cors-wildcard
app.use(cors());
app.use(cors({ origin: 'https://app.example.com' }));

// ruleid: route-without-auth
app.post('/projects', async (req, res) => {
  const project = await createProject(req.body);
  // TODO call requireAuth() here. A comment must not silence the rule.
  /* verifyToken() */
  res.json(project);
});
app.post('/teams', requireLogin, async (req, res) => res.json(await createTeam(req.body)));
app.post('/files', async (req, res) => {
  await requireAuth(req);
  res.json(await saveFile(req.body));
});
app.delete('/files', async (req, res) => {
  res.json(await removeAll(req.user.id));
});
app.get('/health', (req, res) => {
  res.send('ok');
});

export const appRouter = router({
  // ruleid: public-procedure-mutation
  rename: publicProcedure.input(schema).mutation(({ input }) => rename(input)),
  list: publicProcedure.query(() => list()),
  remove: protectedProcedure.input(schema).mutation(({ input }) => remove(input)),
});

app.get('/notes/:id', requireLogin, async (req, res) => {
  // ruleid: idor-direct-id-query
  const byId = await Note.findById(req.params.id);
  // ruleid: idor-direct-id-query
  const one = await Note.findOne({ _id: req.params.id });
  const mine = await Note.findOne({ _id: req.params.id, userId: req.user.id });
  res.json([byId, one, mine]);
});

async function deleteNote(noteId) {
  // ruleid: idor-id-parameter
  await Note.deleteOne({ _id: noteId });
}
async function deleteOwnNote(noteId, userId) {
  await Note.deleteOne({ _id: noteId, userId });
}
async function readNote(noteId) {
  return Note.findOne({ _id: noteId });
}

function trailingSlash(req, res) {
  // ruleid: open-redirect
  res.redirect(301, req.originalUrl + '/');
  // ruleid: open-redirect
  res.setHeader('Location', req.query.next);
  res.redirect(`/users/${req.params.id}`);
}

function isTrusted(url, baseUrl) {
  // ruleid: open-redirect-prefix-check
  if (url.startsWith(baseUrl)) return true;
  return url.startsWith('/') || new URL(url).origin === baseUrl;
}

function commands(command, name, link) {
  // ruleid: exec-shell-interpreter
  spawn('sh', ['-c', command]);
  spawn('git', ['log', name]);
  // ruleid: exec-with-user-input
  childProcess.execSync(`where ${name}`);
  /^v(\d+)/.exec(name);
  // ruleid: exec-with-user-input
  spawn(command, { shell: true });
  spawn('git', [name], { shell: false });
  // ruleid: exec-open-url
  open(link);
  open('https://example.com');
}

function scripts(code) {
  // ruleid: eval-user-input
  vm.runInContext(code, sandbox);
  // ruleid: eval-user-input
  new vm.Script(code);
}

async function queries(name, column) {
  // ruleid: sql-text-with-value
  await sqlite.all(`SELECT * FROM notes WHERE id = ${name}`);
  await sqlite.all('SELECT * FROM notes WHERE id = ?', [name]);
  // ruleid: sql-unescaped-helper
  await db.execute(sql`SELECT * FROM notes ORDER BY ${sql.raw(column)}`);
  await db.execute(sql`SELECT * FROM notes WHERE name = ${name}`);
}

async function preview({ imageUrl, id }) {
  // ruleid: fetch-url-parameter
  await fetch(imageUrl);
  await fetch(`https://api.example.com/items/${id}`);
}
