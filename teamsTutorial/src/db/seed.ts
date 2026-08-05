import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcrypt';
import { db, sqlite } from './index.js';
import { tasks, users, type NewTask } from './schema.js';

const SALT_ROUNDS = 10;
const DEMO_PASSWORD = 'password123';

const DEMO_USERS = [
  { email: 'alice@example.com', name: 'Alice Chen' },
  { email: 'bob@example.com', name: 'Bob Martinez' },
];

const tasksFor = (userId: number, offset: number): NewTask[] => [
  {
    userId,
    title: 'Set up project repository',
    description: 'Initialize the repo, add README and CI config.',
    status: 'done',
    order: 0,
  },
  {
    userId,
    title: 'Design database schema',
    description: 'Users and tasks tables with Drizzle ORM.',
    status: 'done',
    order: 1,
  },
  {
    userId,
    title: 'Build authentication flow',
    description: 'JWT register/login endpoints with bcrypt hashing.',
    status: 'in_progress',
    order: 0,
  },
  {
    userId,
    title: 'Implement Kanban drag and drop',
    description: offset === 0 ? 'Move cards between columns and persist order.' : null,
    status: 'in_progress',
    order: 1,
  },
  {
    userId,
    title: 'Write integration tests',
    description: 'Cover auth and task CRUD end to end.',
    status: 'todo',
    order: 0,
  },
  {
    userId,
    title: 'Polish empty states',
    description: 'Show a friendly placeholder when a column has no tasks.',
    status: 'todo',
    order: 1,
  },
];

export const seed = async (): Promise<{ users: number; tasks: number }> => {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, SALT_ROUNDS);

  db.delete(tasks).run();
  db.delete(users).run();

  const inserted = db
    .insert(users)
    .values(DEMO_USERS.map((user) => ({ ...user, password: passwordHash })))
    .returning({ id: users.id })
    .all();

  const rows = inserted.flatMap((user, index) => tasksFor(user.id, index));
  db.insert(tasks).values(rows).run();

  return { users: inserted.length, tasks: rows.length };
};

// Only self-execute (and close the shared connection) when run directly as a
// script, so importing this module for test fixtures is side-effect free.
const isCliEntrypoint =
  process.argv[1] !== undefined && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url);

if (isCliEntrypoint) {
  const counts = await seed();
  console.log(`Seeded ${counts.users} users and ${counts.tasks} tasks.`);
  console.log(`Demo login: ${DEMO_USERS[0].email} / ${DEMO_PASSWORD}`);
  sqlite.close();
}
