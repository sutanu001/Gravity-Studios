const fs = require('fs');
const path = require('path');

let dbType = 'sqlite';
let pgClient = null;
let sqliteDb = null;
let jsonDb = null; // Fallback database to prevent crashes if native engines fail

const DB_FILE_PATH = path.join(__dirname, 'cllab_database.db');
const JSON_DB_PATH = path.join(__dirname, 'cllab_fallback_db.json');

// Pure JSON fallback DB functions
function initJsonDb() {
  dbType = 'json';
  console.log('⚠️ Using pure JS JSON file database fallback');
  if (!fs.existsSync(JSON_DB_PATH)) {
    fs.writeFileSync(JSON_DB_PATH, JSON.stringify({
      users: [],
      projects: [],
      collaborators: [],
      files: [],
      commits: [],
      comments: []
    }, null, 2));
  }
  try {
    jsonDb = JSON.parse(fs.readFileSync(JSON_DB_PATH, 'utf8'));
  } catch (err) {
    jsonDb = { users: [], projects: [], collaborators: [], files: [], commits: [], comments: [] };
  }
}

function saveJsonDb() {
  if (dbType === 'json' && jsonDb) {
    fs.writeFileSync(JSON_DB_PATH, JSON.stringify(jsonDb, null, 2));
  }
}

async function connect() {
  // Check if PG credentials are provided in env
  const pgUrl = process.env.DATABASE_URL;
  if (pgUrl) {
    try {
      const { Client } = require('pg');
      pgClient = new Client({
        connectionString: pgUrl,
        connectionTimeoutMillis: 5000
      });
      await pgClient.connect();
      dbType = 'pg';
      console.log('✅ Connected to PostgreSQL Database');
      return;
    } catch (err) {
      console.error('❌ Failed to connect to PostgreSQL, falling back to SQLite.', err.message);
    }
  }

  // Fallback to SQLite
  try {
    const sqlite3 = require('sqlite3').verbose();
    sqliteDb = new sqlite3.Database(DB_FILE_PATH, (err) => {
      if (err) {
        console.error('❌ Failed to open SQLite database, falling back to JSON db.', err.message);
        initJsonDb();
      } else {
        dbType = 'sqlite';
        console.log(`✅ Connected to SQLite database at: ${DB_FILE_PATH}`);
      }
    });
  } catch (err) {
    console.error('❌ sqlite3 module not available or failed to load. Falling back to JSON DB.', err.message);
    initJsonDb();
  }
}

// Execute queries compatibly
async function query(sql, params = []) {
  if (dbType === 'pg') {
    const res = await pgClient.query(sql, params);
    return res;
  } else if (dbType === 'sqlite') {
    return new Promise((resolve, reject) => {
      // Translate Postgres $1, $2 syntax into SQLite ?, ? syntax
      const sqliteSql = sql.replace(/\$(\d+)/g, '?');
      
      const isInsert = sqliteSql.trim().toUpperCase().startsWith('INSERT');
      const isUpdateOrDelete = sqliteSql.trim().toUpperCase().startsWith('UPDATE') || sqliteSql.trim().toUpperCase().startsWith('DELETE');
      
      if (isInsert || isUpdateOrDelete || sqliteSql.trim().toUpperCase().startsWith('CREATE') || sqliteSql.trim().toUpperCase().startsWith('DROP')) {
        sqliteDb.run(sqliteSql, params, function (err) {
          if (err) return reject(err);
          resolve({ rows: [], lastID: this.lastID, changes: this.changes });
        });
      } else {
        sqliteDb.all(sqliteSql, params, (err, rows) => {
          if (err) return reject(err);
          resolve({ rows });
        });
      }
    });
  } else {
    // Pure JSON DB Query implementation (to prevent server crashes)
    return queryJsonDb(sql, params);
  }
}

// Initialize schemas in database
async function initSchemas() {
  const usersSchema = `
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE,
      email TEXT UNIQUE,
      password TEXT
    );
  `;
  const projectsSchema = `
    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      name TEXT,
      code TEXT UNIQUE,
      owner_id TEXT,
      FOREIGN KEY(owner_id) REFERENCES users(id)
    );
  `;
  const collaboratorsSchema = `
    CREATE TABLE IF NOT EXISTS project_collaborators (
      project_id TEXT,
      user_id TEXT,
      permission TEXT,
      PRIMARY KEY(project_id, user_id),
      FOREIGN KEY(project_id) REFERENCES projects(id),
      FOREIGN KEY(user_id) REFERENCES users(id)
    );
  `;
  const filesSchema = `
    CREATE TABLE IF NOT EXISTS files (
      id TEXT PRIMARY KEY,
      project_id TEXT,
      path TEXT,
      content TEXT,
      FOREIGN KEY(project_id) REFERENCES projects(id)
    );
  `;
  const commitsSchema = `
    CREATE TABLE IF NOT EXISTS commits (
      id TEXT PRIMARY KEY,
      project_id TEXT,
      message TEXT,
      author TEXT,
      timestamp TEXT,
      snapshot TEXT,
      FOREIGN KEY(project_id) REFERENCES projects(id)
    );
  `;
  const commentsSchema = `
    CREATE TABLE IF NOT EXISTS comments (
      id TEXT PRIMARY KEY,
      project_id TEXT,
      file_path TEXT,
      line_number INTEGER,
      author TEXT,
      comment_text TEXT,
      timestamp TEXT,
      FOREIGN KEY(project_id) REFERENCES projects(id)
    );
  `;

  await query(usersSchema);
  await query(projectsSchema);
  await query(collaboratorsSchema);
  await query(filesSchema);
  await query(commitsSchema);
  await query(commentsSchema);
}

// Helper to query JSON fallback DB
function queryJsonDb(sql, params) {
  const sqlUpper = sql.trim().toUpperCase();
  
  if (sqlUpper.startsWith('SELECT * FROM USERS WHERE EMAIL =')) {
    const email = params[0];
    const user = jsonDb.users.find(u => u.email === email);
    return { rows: user ? [user] : [] };
  }
  if (sqlUpper.startsWith('SELECT * FROM USERS WHERE ID =')) {
    const id = params[0];
    const user = jsonDb.users.find(u => u.id === id);
    return { rows: user ? [user] : [] };
  }
  if (sqlUpper.startsWith('INSERT INTO USERS')) {
    const [id, username, email, password] = params;
    jsonDb.users.push({ id, username, email, password });
    saveJsonDb();
    return { rows: [] };
  }
  if (sqlUpper.startsWith('SELECT * FROM PROJECTS WHERE CODE =')) {
    const code = params[0];
    const project = jsonDb.projects.find(p => p.code === code);
    return { rows: project ? [project] : [] };
  }
  if (sqlUpper.startsWith('SELECT * FROM PROJECTS WHERE ID =')) {
    const id = params[0];
    const project = jsonDb.projects.find(p => p.id === id);
    return { rows: project ? [project] : [] };
  }
  if (sqlUpper.startsWith('INSERT INTO PROJECTS')) {
    const [id, name, code, owner_id] = params;
    jsonDb.projects.push({ id, name, code, owner_id });
    saveJsonDb();
    return { rows: [] };
  }
  if (sqlUpper.includes('FROM PROJECT_COLLABORATORS') && sqlUpper.includes('WHERE PROJECT_ID =')) {
    const projectId = params[0];
    const userId = params[1];
    
    if (userId !== undefined) {
      const match = jsonDb.collaborators.find(c => c.project_id === projectId && c.user_id === userId);
      return { rows: match ? [match] : [] };
    }
    
    // Join with users table
    const list = jsonDb.collaborators
      .filter(c => c.project_id === projectId)
      .map(c => {
        const u = jsonDb.users.find(usr => usr.id === c.user_id) || {};
        return { user_id: c.user_id, permission: c.permission, username: u.username, email: u.email };
      });
    return { rows: list };
  }
  if (sqlUpper.startsWith('INSERT INTO PROJECT_COLLABORATORS')) {
    const [project_id, user_id, permission] = params;
    jsonDb.collaborators = jsonDb.collaborators.filter(c => !(c.project_id === project_id && c.user_id === user_id));
    jsonDb.collaborators.push({ project_id, user_id, permission });
    saveJsonDb();
    return { rows: [] };
  }
  if (sqlUpper.startsWith('UPDATE PROJECT_COLLABORATORS')) {
    const [permission, project_id, user_id] = params;
    const match = jsonDb.collaborators.find(c => c.project_id === project_id && c.user_id === user_id);
    if (match) match.permission = permission;
    saveJsonDb();
    return { rows: [] };
  }
  if (sqlUpper.startsWith('DELETE FROM PROJECT_COLLABORATORS')) {
    const project_id = params[0];
    jsonDb.collaborators = jsonDb.collaborators.filter(c => c.project_id !== project_id);
    saveJsonDb();
    return { rows: [] };
  }
  if (sqlUpper.startsWith('SELECT * FROM FILES WHERE PROJECT_ID =')) {
    const projectId = params[0];
    const pathVal = params[1];
    if (pathVal !== undefined) {
      const file = jsonDb.files.find(f => f.project_id === projectId && f.path === pathVal);
      return { rows: file ? [file] : [] };
    }
    const list = jsonDb.files.filter(f => f.project_id === projectId);
    return { rows: list };
  }
  if (sqlUpper.startsWith('INSERT INTO FILES')) {
    const [id, project_id, pathVal, content] = params;
    jsonDb.files.push({ id, project_id, path: pathVal, content });
    saveJsonDb();
    return { rows: [] };
  }
  if (sqlUpper.startsWith('UPDATE FILES SET CONTENT =')) {
    const [content, project_id, pathVal] = params;
    const file = jsonDb.files.find(f => f.project_id === project_id && f.path === pathVal);
    if (file) file.content = content;
    saveJsonDb();
    return { rows: [] };
  }
  if (sqlUpper.startsWith('DELETE FROM FILES')) {
    const projectId = params[0];
    const pathVal = params[1];
    if (pathVal !== undefined) {
      jsonDb.files = jsonDb.files.filter(f => !(f.project_id === projectId && f.path === pathVal));
    } else {
      jsonDb.files = jsonDb.files.filter(f => f.project_id !== projectId);
    }
    saveJsonDb();
    return { rows: [] };
  }
  if (sqlUpper.startsWith('SELECT * FROM COMMITS WHERE PROJECT_ID =')) {
    const projectId = params[0];
    const list = jsonDb.commits.filter(c => c.project_id === projectId).sort((a, b) => b.timestamp.localeCompare(a.timestamp));
    return { rows: list };
  }
  if (sqlUpper.startsWith('INSERT INTO COMMITS')) {
    const [id, project_id, message, author, timestamp, snapshot] = params;
    jsonDb.commits.push({ id, project_id, message, author, timestamp, snapshot });
    saveJsonDb();
    return { rows: [] };
  }
  if (sqlUpper.startsWith('DELETE FROM COMMITS')) {
    const projectId = params[0];
    jsonDb.commits = jsonDb.commits.filter(c => c.project_id !== projectId);
    saveJsonDb();
    return { rows: [] };
  }
  if (sqlUpper.startsWith('SELECT * FROM COMMENTS WHERE PROJECT_ID =')) {
    const projectId = params[0];
    const list = jsonDb.comments.filter(c => c.project_id === projectId).sort((a, b) => a.timestamp.localeCompare(b.timestamp));
    return { rows: list };
  }
  if (sqlUpper.startsWith('INSERT INTO COMMENTS')) {
    const [id, project_id, file_path, line_number, author, comment_text, timestamp] = params;
    jsonDb.comments.push({ id, project_id, file_path, line_number, author, comment_text, timestamp });
    saveJsonDb();
    return { rows: [] };
  }
  if (sqlUpper.startsWith('DELETE FROM COMMENTS WHERE FILE_PATH IN')) {
    const projectId = params[0];
    const filePaths = jsonDb.files.filter(f => f.project_id === projectId).map(f => f.path);
    jsonDb.comments = jsonDb.comments.filter(c => !filePaths.includes(c.file_path));
    saveJsonDb();
    return { rows: [] };
  }
  if (sqlUpper.startsWith('DELETE FROM COMMENTS WHERE ID =')) {
    const id = params[0];
    jsonDb.comments = jsonDb.comments.filter(c => c.id !== id);
    saveJsonDb();
    return { rows: [] };
  }
  if (sqlUpper.startsWith('DELETE FROM PROJECTS WHERE ID =')) {
    const id = params[0];
    jsonDb.projects = jsonDb.projects.filter(p => p.id !== id);
    saveJsonDb();
    return { rows: [] };
  }
  if (sqlUpper.includes('SELECT P.* FROM PROJECTS P')) {
    // My Projects list query
    const userId = params[0];
    const list = jsonDb.projects.filter(p => p.owner_id === userId || jsonDb.collaborators.some(c => c.project_id === p.id && c.user_id === userId));
    return { rows: list };
  }
  
  return { rows: [] };
}

module.exports = {
  connect,
  query,
  initSchemas
};