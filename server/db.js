/**
 * 数据持久层 —— 基于 Node.js 内置 node:sqlite（零外部依赖）
 * 负责：玩家存档、排行榜、聊天记录、竞速赛事记录
 */
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(__dirname, '..', 'data');
const DB_PATH = join(DATA_DIR, 'packet-town.db');

mkdirSync(DATA_DIR, { recursive: true });

export const db = new DatabaseSync(DB_PATH);

// 初始化表结构
db.exec(`
  CREATE TABLE IF NOT EXISTS players (
    id            TEXT PRIMARY KEY,
    name          TEXT NOT NULL,
    coins         INTEGER NOT NULL DEFAULT 0,
    xp            INTEGER NOT NULL DEFAULT 0,
    completed     TEXT NOT NULL DEFAULT '[]',
    created_at    TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS chat_log (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    player_name   TEXT NOT NULL,
    message       TEXT NOT NULL,
    created_at    TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS relay_wins (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    player_name   TEXT NOT NULL,
    landmark      TEXT NOT NULL,
    reward        INTEGER NOT NULL DEFAULT 0,
    created_at    TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

/* ---------------- 玩家 ---------------- */

export function getPlayer(id) {
  const row = db.prepare('SELECT * FROM players WHERE id = ?').get(id);
  if (!row) return null;
  return { ...row, completed: JSON.parse(row.completed) };
}

export function upsertPlayer(id, name) {
  const existing = getPlayer(id);
  if (existing) {
    db.prepare('UPDATE players SET name = ?, updated_at = datetime(\'now\') WHERE id = ?').run(name, id);
    return getPlayer(id);
  }
  db.prepare('INSERT INTO players (id, name) VALUES (?, ?)').run(id, name);
  return getPlayer(id);
}

export function saveProgress(id, { coins, xp, completed }) {
  db.prepare(`
    UPDATE players
    SET coins = ?, xp = ?, completed = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(coins, xp, JSON.stringify(completed), id);
  return getPlayer(id);
}

export function leaderboard(limit = 10) {
  return db.prepare(`
    SELECT name, coins, xp,
           json_array_length(completed) AS challenges,
           updated_at
    FROM players
    ORDER BY xp DESC, coins DESC
    LIMIT ?
  `).all(limit);
}

/* ---------------- 聊天 ---------------- */

export function addChat(playerName, message) {
  db.prepare('INSERT INTO chat_log (player_name, message) VALUES (?, ?)').run(playerName, message);
  // 只保留最近 100 条
  db.prepare(`
    DELETE FROM chat_log WHERE id NOT IN (
      SELECT id FROM chat_log ORDER BY id DESC LIMIT 100
    )
  `).run();
}

export function recentChat(limit = 20) {
  return db.prepare(`
    SELECT player_name, message, created_at
    FROM chat_log ORDER BY id DESC LIMIT ?
  `).all(limit).reverse();
}

/* ---------------- 竞速赛事 ---------------- */

export function addRelayWin(playerName, landmark, reward) {
  db.prepare(`
    INSERT INTO relay_wins (player_name, landmark, reward) VALUES (?, ?, ?)
  `).run(playerName, landmark, reward);
}

export function relayHistory(limit = 10) {
  return db.prepare(`
    SELECT player_name, landmark, reward, created_at
    FROM relay_wins ORDER BY id DESC LIMIT ?
  `).all(limit);
}

export function serverStats() {
  const players = db.prepare('SELECT COUNT(*) AS n FROM players').get().n;
  const chats = db.prepare('SELECT COUNT(*) AS n FROM chat_log').get().n;
  const relays = db.prepare('SELECT COUNT(*) AS n FROM relay_wins').get().n;
  const totalCoins = db.prepare('SELECT COALESCE(SUM(coins),0) AS n FROM players').get().n;
  return { players, chats, relays, totalCoins };
}
