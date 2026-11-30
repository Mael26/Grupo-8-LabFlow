// Métricas Lean de flujo calculadas desde el historial Git real (sin datos escritos a mano).
// Cycle Time: desde que se crea la rama (reflog local) o, si no hay reflog, desde su primer commit,
// hasta su merge en main.
// Throughput: cantidad de ramas integradas en main por día calendario.
// Uso: npm run metrics:flow
import { execFileSync } from 'node:child_process';

function git(args) {
  return execFileSync('git', args, { encoding: 'utf8' }).trim();
}

function branchCreatedAt(branch) {
  try {
    const entries = git(['reflog', 'show', '--date=iso-strict', '--format=%gd|%gs', branch]).split('\n');
    const created = entries.find((line) => line.includes('|branch: Created from'));
    const match = created && created.match(/@\{([^}]+)\}/);
    return match ? new Date(match[1]).toISOString() : null;
  } catch {
    return null;
  }
}

function formatDuration(ms) {
  const totalSeconds = Math.round(ms / 1000);
  if (totalSeconds < 120) return `${totalSeconds} s`;
  const minutes = Math.round(totalSeconds / 60);
  if (minutes < 120) return `${minutes} min`;
  return `${(minutes / 60).toFixed(1)} h`;
}

const merges = git(['log', 'main', '--first-parent', '--merges', '--reverse', '--format=%H|%cI|%s'])
  .split('\n')
  .filter(Boolean)
  .map((line) => {
    const [sha, mergedAt, ...subject] = line.split('|');
    return { sha, mergedAt, subject: subject.join('|') };
  });

const toIso = (value) => new Date(value).toISOString();
const rows = merges.map((merge) => {
  const branchCommits = git(['log', '--reverse', '--format=%cI', `${merge.sha}^1..${merge.sha}^2`])
    .split('\n')
    .filter(Boolean);
  const branch = (merge.subject.match(/(?:from |branch ')([\w./-]+)/) || [])[1] || merge.subject.slice(0, 40);
  const createdAt = branchCreatedAt(branch);
  const firstCommitAt = branchCommits[0] || merge.mergedAt;
  const startedAt = createdAt && Date.parse(createdAt) < Date.parse(firstCommitAt) ? createdAt : firstCommitAt;
  const cycleMs = new Date(merge.mergedAt).getTime() - new Date(startedAt).getTime();
  return { branch, startedAt: toIso(startedAt), mergedAt: toIso(merge.mergedAt), commits: branchCommits.length, cycleMs };
});

const lines = [];
lines.push('Métricas de flujo calculadas desde git (rama -> merge en main)');
lines.push('');
lines.push('| Rama integrada | Inicio (creación de rama o 1er commit) | Merge en main | Commits | Cycle Time |');
lines.push('|---|---|---|---|---|');
for (const r of rows) {
  lines.push(`| ${r.branch} | ${r.startedAt} | ${r.mergedAt} | ${r.commits} | ${formatDuration(r.cycleMs)} |`);
}

const byDay = new Map();
for (const r of rows) {
  const day = r.mergedAt.slice(0, 10);
  byDay.set(day, (byDay.get(day) || 0) + 1);
}
lines.push('');
lines.push('Throughput (ramas integradas por día):');
for (const [day, count] of byDay) {
  lines.push(`- ${day}: ${count}`);
}
lines.push('');
lines.push('Horas en UTC. Nota: estos valores salen de git (commits y reflog local). Si el historial se consolidó');
lines.push('en una sola sesión, el Cycle Time refleja esa consolidación y no la duración del trabajo previo.');

process.stdout.write(`${lines.join('\n')}\n`);
