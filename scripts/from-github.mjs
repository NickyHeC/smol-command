// Writes public/factory.json from GitHub: open issues and pull requests, and what was merged in the last day. It only reads.
// It uses the GitHub command line tool, so sign in once with `gh auth login`. What it reads is set in factory.config.json.
//   node scripts/from-github.mjs          once
//   node scripts/from-github.mjs --watch  again and again, every `every` seconds
import { execFile } from 'node:child_process';
import { readFile, rename, writeFile } from 'node:fs/promises';
import { promisify } from 'node:util';

const run = promisify(execFile), gh = async (...a) => JSON.parse((await run('gh', a, { maxBuffer: 32e6, timeout: 60000 })).stdout);
const OUT = 'public/factory.json', PLANETS = ['cloud', 'website', 'api', 'mobile', 'docs', 'wiki', 'cli', 'open'];
const c = JSON.parse(await readFile('factory.config.json', 'utf8').catch(() => { console.error('There is no factory.config.json. Copy docs/factory.config.example.json to it and fill in your repositories.'); process.exit(1); }));
for (const [id, p] of Object.entries(c.planets)) { if (!PLANETS.includes(id)) throw new Error(`"${id}" is not a planet. Use one of: ${PLANETS.join(', ')}.`); if (!/^[\w.-]+\/[\w.-]+$/.test(p.repo)) throw new Error(`"${p.repo}" should look like owner/repository.`); }
const label = { waiting: 'waiting', paused: 'paused', growth: 'growth', project: 'project:', ship: 'ship:', ...c.labels }, every = Math.max(30, c.every ?? 60);
/** How the checks of a pull request stand: any failure counts, then any that still runs. */
const checks = l => { const s = (l ?? []).map(x => x.conclusion || x.state || x.status); return s.some(x => /FAIL|ERROR|TIMED_OUT|CANCELLED|ACTION_REQUIRED/.test(x)) ? 'fail' : s.some(x => /PENDING|QUEUED|IN_PROGRESS|EXPECTED|WAITING/.test(x)) ? 'pending' : 'pass'; };
const about = l => { const names = l.map(x => x.name), after = s => names.find(n => n.startsWith(s))?.slice(s.length).trim(); return { waits: names.includes(label.waiting), paused: names.includes(label.paused), board: names.includes(label.growth) ? 'growth' : 'coding', project: after(label.project), ship: after(label.ship) }; };

async function planet(id, { repo }) {
  const day = new Date(Date.now() - 864e5).toISOString().slice(0, 10), R = ['--repo', repo];
  const [issues, open, merged, languages] = await Promise.all([
    gh('issue', 'list', ...R, '--limit', '40', '--json', 'number,title,labels,updatedAt'),
    gh('pr', 'list', ...R, '--limit', '40', '--json', 'number,title,labels,updatedAt,isDraft,reviewDecision,statusCheckRollup,author'),
    gh('pr', 'list', ...R, '--state', 'merged', '--search', `merged:>=${day}`, '--limit', '10', '--json', 'number,title,labels,mergedAt'),
    gh('api', `repos/${repo}/languages`),
  ]);
  const task = (x, status, since, a) => ({ id: `${id}-${x.number}`, board: a.board, planet: id, title: x.title, note: `${repo} number ${x.number}`, status, since, ship: a.ship, project: a.project });
  const pulls = open.map(x => { const a = about(x.labels), k = checks(x.statusCheckRollup), status = a.paused ? 'paused' : a.waits ? 'you' : x.isDraft ? 'doing' : k === 'fail' ? 'failed' : x.reviewDecision === 'CHANGES_REQUESTED' ? 'doing' : 'review'; return { x, a, k, status }; });
  return {
    size: Object.values(languages).reduce((a, b) => a + b, 0) / 1e6,
    tasks: [...issues.map(x => { const a = about(x.labels); return task(x, a.waits ? 'you' : 'todo', x.updatedAt, a); }), ...pulls.map(({ x, a, status }) => task(x, status, x.updatedAt, a)), ...merged.map(x => task(x, 'done', x.mergedAt, about(x.labels)))],
    pulls: pulls.map(({ x, k, status }) => ({ number: x.number, title: x.title, planet: id, by: x.author?.login ?? 'someone', checks: k, status, since: x.updatedAt, task: `${id}-${x.number}` })),
  };
}
/** What was read last, kept for a repository that does not answer. */
const kept = new Map();
async function write() {
  const all = await Promise.all(Object.entries(c.planets).map(async ([id, p]) => { try { const r = await planet(id, p); kept.set(id, { ...r, at: new Date().toISOString() }); return [id, p, true]; } catch (e) { console.error(`${p.repo} was not read: ${String(e.stderr || e.message).trim().split('\n')[0]}`); return [id, p, false]; } }));
  if (!kept.size) throw new Error('No repository could be read.');
  const got = id => kept.get(id) ?? { size: 1, tasks: [], pulls: [], at: undefined };
  const feed = { updated: new Date().toISOString(), every: Math.min(30, every), planets: Object.fromEntries(all.map(([id, p]) => [id, { name: p.name ?? p.repo.split('/')[1], what: p.what ?? p.repo, uses: p.uses ?? [], size: +(p.size ?? got(id).size).toFixed(2) }])), boards: c.boards, tasks: all.flatMap(([id]) => got(id).tasks), pulls: all.flatMap(([id]) => got(id).pulls), projects: c.projects ?? [], agents: c.agents, deploy: c.deploy, sources: all.map(([id, p, ok]) => ({ id, name: p.repo, what: 'Issues, pull requests and checks', ok, note: ok ? '' : kept.has(id) ? 'Did not answer: what you see is from the last reading' : 'Has never been read', at: got(id).at })) };
  await writeFile(OUT + '.new', JSON.stringify(feed, null, 1)); await rename(OUT + '.new', OUT); console.log(`${new Date().toTimeString().slice(0, 8)}  ${feed.tasks.length} tasks from ${all.filter(a => a[2]).length} of ${all.length} repositories`);
}
await write(); if (process.argv.includes('--watch')) for (;;) { await new Promise(r => setTimeout(r, every * 1000)); await write().catch(e => console.error(e.message)); }
