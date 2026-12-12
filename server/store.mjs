import {DatabaseSync} from 'node:sqlite';
import {randomBytes, createHash} from 'node:crypto';

export const random = () => randomBytes(32).toString('base64url');
export const digest = value => createHash('sha256').update(value).digest('base64url');
export const lifetime = 7 * 86400;
const idle = 12 * 3600;

export function openStore(file) {
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA foreign_keys=ON;
    PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY, subject TEXT NOT NULL UNIQUE
    );
    CREATE TABLE IF NOT EXISTS plans (
      id INTEGER PRIMARY KEY, version INTEGER NOT NULL DEFAULT 1, content TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS members (
      user INTEGER PRIMARY KEY REFERENCES users, plan INTEGER NOT NULL REFERENCES plans,
      role TEXT NOT NULL CHECK(role IN ('owner','editor','reader')),
      preferences TEXT
    );
    CREATE TABLE IF NOT EXISTS sessions (
      hash TEXT PRIMARY KEY, user INTEGER NOT NULL REFERENCES users,
      csrf TEXT NOT NULL, expires INTEGER NOT NULL, touched INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS audit (
      time INTEGER NOT NULL, actor INTEGER, event TEXT NOT NULL
    );
  `);
  const query = sql => db.prepare(sql);
  const audit = (actor,event) => query('INSERT INTO audit VALUES(unixepoch(),?,?)').run(actor,event);
  function atomic(fn) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
  const access = user => query('SELECT * FROM members WHERE user=?').get(user);
  return {
    close: () => db.close(),
    audit,
    login(subject, previous) {
      return atomic(() => {
        query('INSERT OR IGNORE INTO users(subject) VALUES(?)').run(subject);
        const {id} = query('SELECT id FROM users WHERE subject=?').get(subject);
        const token = random();
        query('DELETE FROM sessions WHERE hash=? OR expires<=unixepoch() OR touched<=unixepoch()-?')
          .run(digest(previous), idle);
        query('INSERT INTO sessions VALUES(?,?,?,unixepoch()+?,unixepoch())')
          .run(digest(token),id,random(),lifetime);
        audit(id,'login');
        return token;
      });
    },
    session(token) {
      if (!token) return;
      return query(`UPDATE sessions SET touched=unixepoch()
        WHERE hash=? AND expires>unixepoch() AND touched>unixepoch()-? RETURNING user,csrf`)
        .get(digest(token),idle);
    },
    logout(token,user) {
      query('DELETE FROM sessions WHERE hash=?').run(digest(token));
      audit(user,'logout');
    },
    read(user) {
      const row = query(`SELECT role, version, content, preferences FROM members
        JOIN plans ON members.plan=plans.id WHERE user=?`).get(user);
      return row && {role:row.role,version:row.version,plan:JSON.parse(row.content),
        preferences:JSON.parse(row.preferences)};
    },
    create(user,content) {
      return atomic(() => {
        if (access(user)) return 409;
        const {lastInsertRowid} = query('INSERT INTO plans(content) VALUES(?)').run(JSON.stringify(content));
        query("INSERT INTO members(user,plan,role) VALUES(?,?,'owner')").run(user,lastInsertRowid);
        audit(user,'create');
        return 201;
      });
    },
    save(user,version,content) {
      return atomic(() => {
        const member = access(user);
        if (!member || member.role === 'reader') return 403;
        const {changes} = query('UPDATE plans SET content=?,version=version+1 WHERE id=? AND version=?')
          .run(JSON.stringify(content),member.plan,version);
        return changes ? 200 : 409;
      });
    },
    preferences(user,value) {
      return query('UPDATE members SET preferences=? WHERE user=?')
        .run(JSON.stringify(value),user).changes ? 200 : 403;
    }
  };
}
