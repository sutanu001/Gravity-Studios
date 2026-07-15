const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const helmet = require('helmet'); // For security headers
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const dotenv = require('dotenv');
const db = require('./db');
const { spawn } = require('child_process');
const path = require('path');
const { v4: uuidv4 } = require('uuid'); // For generating secure, unique IDs
const { body, validationResult } = require('express-validator'); // For input validation
const nodeHttp = require('http');
const archiver = require('archiver');

dotenv.config();

const app = express();
const server = http.createServer(app);

// --- Security Enhancement: Stricter CORS Policy ---
const allowedOrigins = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:3000', // Your legacy React development server
  'https://your-production-frontend.com' // Your production frontend URL
];

const corsOptions = {
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  methods: ['GET', 'POST', 'DELETE', 'PUT', 'OPTIONS'],
  credentials: true
};

const io = new Server(server, {
  cors: corsOptions
});

const JWT_SECRET = process.env.JWT_SECRET;
const PORT = process.env.PORT || 5000;

app.use(helmet()); // --- Security Enhancement: Add security headers ---
app.use(cors(corsOptions)); // --- Security Enhancement: Use stricter CORS ---
app.use(express.json());

app.use((req, res, next) => {
  console.log(`[HTTP] ${req.method} ${req.url}`);
  next();
});

// --- Security Enhancement: Fail fast if JWT_SECRET is not set ---
if (!JWT_SECRET) {
  console.error('FATAL ERROR: JWT_SECRET is not defined in the environment variables.');
  process.exit(1);
}

// Helper middleware to verify JWT
function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  
  if (!token) return res.status(401).json({ error: 'Access token required' });
  
  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) return res.status(403).json({ error: 'Invalid or expired token' });
    req.user = user;
    next();
  });
}

// ------------------- REST API ENDPOINTS -------------------

// Auth: Sign Up
app.post('/api/auth/signup', [
  // --- Security Enhancement: Input validation ---
  body('username', 'Username is required').not().isEmpty().trim().escape(),
  body('email', 'Please include a valid email').isEmail().normalizeEmail(),
  body('password', 'Password must be 6 or more characters').isLength({ min: 6 })
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  const { username, email, password } = req.body;
  
  try {
    const existing = await db.query('SELECT * FROM users WHERE email = $1', [email]);
    if (existing.rows.length > 0) {
      return res.status(400).json({ error: 'Email already registered' });
    }
    
    const hash = await bcrypt.hash(password, 10);
    const userId = uuidv4(); // --- Security Enhancement: Use UUID for IDs ---
    
    await db.query(
      'INSERT INTO users (id, username, email, password) VALUES ($1, $2, $3, $4)',
      [userId, username, email, hash]
    );
    
    const token = jwt.sign({ id: userId, username, email }, JWT_SECRET, { expiresIn: '7d' });
    res.status(201).json({ token, user: { id: userId, username, email } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal server error during registration' });
  }
});

// Auth: Login
app.post('/api/auth/login', [
  body('email', 'Please include a valid email').isEmail().normalizeEmail(),
  body('password', 'Password is required').exists()
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }
  const { email, password } = req.body;
  
  try {
    const userRes = await db.query('SELECT * FROM users WHERE email = $1', [email]);
    if (userRes.rows.length === 0) {
      return res.status(400).json({ error: 'Invalid credentials' });
    }
    
    const user = userRes.rows[0];
    const match = await bcrypt.compare(password, user.password);
    if (!match) {
      return res.status(400).json({ error: 'Invalid credentials' });
    }
    
    const token = jwt.sign({ id: user.id, username: user.username, email: user.email }, JWT_SECRET, { expiresIn: '7d' });
    res.json({ token, user: { id: user.id, username: user.username, email: user.email } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal server error during login' });
  }
});

// Auth: Me
app.get('/api/auth/me', authenticateToken, async (req, res) => {
  res.json({ user: req.user });
});

// Projects: Create
app.post('/api/projects/create', authenticateToken, async (req, res) => {
  const { name } = req.body;
  if (!name) return res.status(400).json({ error: 'Project name required' });
  
  // Generate 6-digit code
  const code = Math.floor(100000 + Math.random() * 900000).toString();
  const projectId = uuidv4(); // --- Security Enhancement: Use UUID for IDs ---
  
  try {
    await db.query(
      'INSERT INTO projects (id, name, code, owner_id) VALUES ($1, $2, $3, $4)',
      [projectId, name, code, req.user.id]
    );
    
    // Add owner as a write collaborator
    await db.query(
      'INSERT INTO project_collaborators (project_id, user_id, permission) VALUES ($1, $2, $3)',
      [projectId, req.user.id, 'write']
    );
    
    // Populate default files
    const defaultFiles = [
      {
        path: 'README.md',
        content: `# ${name}\n\nWelcome to your real-time collaborative workspace!\n\nShare the 6-digit code **${code}** with your friends to start writing code together.`
      },
      {
        path: 'src/App.js',
        content: `// Real-Time Collaborative Workspace\nconsole.log("Hello from Antigravity VS Code!");\n\nexport function calculateSum(a, b) {\n  return a + b;\n}`
      },
      {
        path: 'src/style.css',
        content: `/* Prettier CSS Formatter Testing */\nbody {\n  background-color: #1e1e1e;\n  color: #d4d4d4;\n  font-family: 'Fira Code', monospace;\n}`
      }
    ];
    
    for (const f of defaultFiles) {
      const fileId = uuidv4(); // --- Security Enhancement: Use UUID for IDs ---
      await db.query(
        'INSERT INTO files (id, project_id, path, content) VALUES ($1, $2, $3, $4)',
        [fileId, projectId, f.path, f.content]
      );
    }

    // Save initial commit
    const snapshotStr = JSON.stringify(defaultFiles.reduce((acc, f) => ({ ...acc, [f.path]: f.content }), {}));
    await db.query(
      'INSERT INTO commits (id, project_id, message, author, timestamp, snapshot) VALUES ($1, $2, $3, $4, $5, $6)',
      [uuidv4(), projectId, 'Initial Commit', req.user.username, new Date().toISOString(), snapshotStr]
    );
    
    res.status(201).json({ id: projectId, name, code, owner_id: req.user.id });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal server error creating project' });
  }
});

// Projects: List mine
app.get('/api/projects/my-projects', authenticateToken, async (req, res) => {
  try {
    const list = await db.query(
      `SELECT DISTINCT p.* FROM projects p 
       LEFT JOIN project_collaborators pc ON p.id = pc.project_id 
       WHERE p.owner_id = $1 OR pc.user_id = $1`,
      [req.user.id]
    );
    res.json({ projects: list.rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error fetching projects' });
  }
});

// Projects: Fetch / Join by 6-digit Room Code
app.get('/api/projects/:code', authenticateToken, async (req, res) => {
  const { code } = req.params;
  
  try {
    const projRes = await db.query('SELECT * FROM projects WHERE code = $1', [code]);
    if (projRes.rows.length === 0) {
      return res.status(404).json({ error: 'Project not found' });
    }
    
    const project = projRes.rows[0];
    
    // Check if user is collaborator, if not, automatically join as read-only or write depending on user type.
    const collabRes = await db.query(
      'SELECT * FROM project_collaborators WHERE project_id = $1 AND user_id = $2',
      [project.id, req.user.id]
    );
    
    let permission = 'read';
    if (collabRes.rows.length === 0) {
      // Automatic join (default to 'write' if owner, otherwise 'write' by default too so they can collaborate, admin can mute/restrict later)
      permission = project.owner_id === req.user.id ? 'write' : 'write';
      await db.query(
        'INSERT INTO project_collaborators (project_id, user_id, permission) VALUES ($1, $2, $3)',
        [project.id, req.user.id, permission]
      );
    } else {
      permission = collabRes.rows[0].permission;
    }
    
    // Fetch files
    const filesRes = await db.query('SELECT * FROM files WHERE project_id = $1', [project.id]);
    
    // Fetch collaborators list
    const collabsList = await db.query(
      `SELECT pc.user_id, pc.permission, u.username, u.email 
       FROM project_collaborators pc 
       JOIN users u ON pc.user_id = u.id 
       WHERE pc.project_id = $1`,
      [project.id]
    );
    
    res.json({
      project,
      permission,
      files: filesRes.rows,
      collaborators: collabsList.rows
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error loading workspace details' });
  }
});

// Download Project as ZIP (Any collaborator or owner)
app.get('/api/projects/:code/download', authenticateToken, async (req, res) => {
  const { code } = req.params;
  
  try {
    const projRes = await db.query('SELECT * FROM projects WHERE code = $1', [code]);
    if (projRes.rows.length === 0) return res.status(404).json({ error: 'Project not found' });
    const project = projRes.rows[0];

    // Check if the user is a collaborator or owner
    const collabRes = await db.query(
      'SELECT * FROM project_collaborators WHERE project_id = $1 AND user_id = $2',
      [project.id, req.user.id]
    );
    if (project.owner_id !== req.user.id && collabRes.rows.length === 0) {
      return res.status(403).json({ error: 'Unauthorized download access' });
    }

    const filesRes = await db.query('SELECT * FROM files WHERE project_id = $1', [project.id]);
    
    // Set headers for download
    res.setHeader('Content-Disposition', `attachment; filename="${project.name.replace(/[^a-zA-Z0-9-_]/g, '_')}.zip"`);
    res.setHeader('Content-Type', 'application/zip');

    const { ZipArchive } = archiver;
    const archive = new ZipArchive({ zlib: { level: 9 } });

    archive.on('error', (err) => {
      throw err;
    });

    archive.pipe(res);

    filesRes.rows.forEach(file => {
      if (file.path.endsWith('.keep')) {
        // Skip directory placeholder marker files
        return;
      }
      archive.append(file.content, { name: file.path });
    });

    await archive.finalize();
  } catch (err) {
    console.error('Download error:', err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Error preparing project zip file' });
    }
  }
});

// Delete Project (Owner Only)
app.delete('/api/projects/:code', authenticateToken, async (req, res) => {
  const { code } = req.params;
  
  try {
    const projRes = await db.query('SELECT * FROM projects WHERE code = $1', [code]);
    if (projRes.rows.length === 0) return res.status(404).json({ error: 'Project not found' });
    const project = projRes.rows[0];

    // Only owner can delete the project
    if (project.owner_id !== req.user.id) {
      return res.status(403).json({ error: 'Only the project owner is permitted to delete this workspace.' });
    }

    // Delete related entities from database
    await db.query('DELETE FROM files WHERE project_id = $1', [project.id]);
    await db.query('DELETE FROM commits WHERE project_id = $1', [project.id]);
    await db.query('DELETE FROM comments WHERE file_path IN (SELECT path FROM files WHERE project_id = $1)', [project.id]);
    await db.query('DELETE FROM project_collaborators WHERE project_id = $1', [project.id]);
    await db.query('DELETE FROM projects WHERE id = $1', [project.id]);

    // Send socket alert to clients connected in the room so they redirect back to dashboard
    io.to(code).emit('project-deleted');

    res.json({ message: 'Project and all related database entries deleted successfully.' });
  } catch (err) {
    console.error('Delete project error:', err);
    res.status(500).json({ error: 'Error deleting project' });
  }
});

// Commits: Save commit (manual snapshot/save)
app.post('/api/projects/:code/commit', authenticateToken, async (req, res) => {
  const { code } = req.params;
  const { message, files } = req.body; // files = { path: content, ... }
  
  if (!message || !files) {
    return res.status(400).json({ error: 'Commit message and snapshot files required' });
  }
  
  try {
    const projRes = await db.query('SELECT * FROM projects WHERE code = $1', [code]);
    if (projRes.rows.length === 0) return res.status(404).json({ error: 'Project not found' });
    const project = projRes.rows[0];
    
    const commitId = uuidv4(); // --- Security Enhancement: Use UUID for IDs ---
    const snapshotStr = JSON.stringify(files);
    
    await db.query(
      'INSERT INTO commits (id, project_id, message, author, timestamp, snapshot) VALUES ($1, $2, $3, $4, $5, $6)',
      [commitId, project.id, message, req.user.username, new Date().toISOString(), snapshotStr]
    );
    
    res.status(201).json({ id: commitId, message, author: req.user.username, timestamp: new Date().toISOString() });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error creating commit' });
  }
});

// Commits: List history
app.get('/api/projects/:code/commits', authenticateToken, async (req, res) => {
  const { code } = req.params;
  
  try {
    const projRes = await db.query('SELECT * FROM projects WHERE code = $1', [code]);
    if (projRes.rows.length === 0) return res.status(404).json({ error: 'Project not found' });
    const project = projRes.rows[0];
    
    const commitsRes = await db.query(
      'SELECT * FROM commits WHERE project_id = $1 ORDER BY timestamp DESC',
      [project.id]
    );
    res.json({ commits: commitsRes.rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error fetching commit logs' });
  }
});

// REST proxy to Python Linter
app.post('/api/lint', authenticateToken, (req, res) => {
  const { code, language } = req.body;
  const payload = JSON.stringify({ code, language });
  const options = {
    hostname: 'localhost',
    port: 8000,
    path: '/',
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(payload)
    }
  };

  const pyReq = nodeHttp.request(options, (pyRes) => {
    let raw = '';
    pyRes.on('data', (chunk) => raw += chunk);
    pyRes.on('end', () => {
      try {
        const parsed = JSON.parse(raw);
        res.json(parsed);
      } catch (e) {
        res.status(500).json({ error: 'Failed to parse linter output', details: raw });
      }
    });
  });

  pyReq.on('error', (err) => {
    console.error('Python Linter connection error:', err.message);
    res.status(500).json({ error: 'Python Linter server offline', details: err.message });
  });

  pyReq.write(payload);
  pyReq.end();
});

// REST proxy to Google Gemini API (or Mock Fallback if no key is configured)
app.post('/api/gemini/chat', authenticateToken, async (req, res) => {
  const geminiApiKey = process.env.GEMINI_API_KEY;
  
  // Fallback to Mock Mode if no API key is specified
  if (!geminiApiKey || geminiApiKey === 'your_gemini_api_key_here' || geminiApiKey === '') {
    const { contents, activeFilePath, files } = req.body;
    // Extract the raw text from request body
    const userPrompt = contents?.[0]?.parts?.[0]?.text || 'Hello';
    const activeFileContent = files?.find(f => f.path === activeFilePath)?.content || '';
    
    // Simulate minor network delay
    await new Promise(r => setTimeout(r, 600));
    
    const mockReply = generateMockGeminiResponse(userPrompt, files || [], activeFilePath, activeFileContent);
    return res.json({
      candidates: [
        {
          content: {
            parts: [{ text: mockReply }]
          }
        }
      ]
    });
  }

  // Detect OpenRouter key and handle it
  if (geminiApiKey && geminiApiKey.startsWith('sk-or-v1-')) {
    try {
      const { contents } = req.body;
      const userPrompt = contents?.[0]?.parts?.[0]?.text || '';
      
      const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${geminiApiKey}`,
          'HTTP-Referer': 'http://localhost:5173',
          'X-Title': 'Gravity Studios'
        },
        body: JSON.stringify({
          model: 'google/gemini-2.5-flash', // Highly performant Gemini model on OpenRouter
          messages: [{ role: 'user', content: userPrompt }],
          temperature: 0.2,
          max_tokens: 4096
        })
      });

      const data = await response.json();
      if (!response.ok) {
        return res.status(response.status).json({ error: data.error?.message || 'OpenRouter API request failed' });
      }

      const textReply = data.choices?.[0]?.message?.content || 'No response returned from OpenRouter model.';
      
      // Translate to Gemini candidates structure
      return res.json({
        candidates: [
          {
            content: {
              parts: [{ text: textReply }]
            }
          }
        ]
      });
    } catch (err) {
      console.error('Backend OpenRouter proxy error:', err.message);
      return res.status(500).json({ error: 'Internal server proxy error connecting to OpenRouter API', details: err.message });
    }
  }

  try {
    const apiEndpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${geminiApiKey}`;
    
    const response = await fetch(apiEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req.body)
    });

    const data = await response.json();
    if (!response.ok) {
      return res.status(response.status).json({ error: data.error?.message || 'Gemini API request failed' });
    }

    res.json(data);
  } catch (err) {
    console.error('Backend Gemini proxy error:', err.message);
    res.status(500).json({ error: 'Internal server proxy error connecting to Gemini API', details: err.message });
  }
});

// Comments: Create
app.post('/api/projects/:code/comments', authenticateToken, async (req, res) => {
  const { code } = req.params;
  const { filePath, lineNumber, commentText } = req.body;
  
  if (!filePath || !lineNumber || !commentText) {
    return res.status(400).json({ error: 'filePath, lineNumber, and commentText required' });
  }

  try {
    const projRes = await db.query('SELECT * FROM projects WHERE code = $1', [code]);
    if (projRes.rows.length === 0) return res.status(404).json({ error: 'Project not found' });
    const project = projRes.rows[0];

    const commentId = uuidv4(); // --- Security Enhancement: Use UUID for IDs ---
    const timestamp = new Date().toISOString();

    await db.query(
      `INSERT INTO comments (id, project_id, file_path, line_number, author, comment_text, timestamp) 
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [commentId, project.id, filePath, parseInt(lineNumber), req.user.username, commentText, timestamp]
    );

    const newComment = { id: commentId, project_id: project.id, file_path: filePath, line_number: parseInt(lineNumber), author: req.user.username, comment_text: commentText, timestamp };
    
    // Broadcast via WS
    io.to(code).emit('comment-added', newComment);

    res.status(201).json(newComment);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error creating comment' });
  }
});

// Comments: List
app.get('/api/projects/:code/comments', authenticateToken, async (req, res) => {
  const { code } = req.params;

  try {
    const projRes = await db.query('SELECT * FROM projects WHERE code = $1', [code]);
    if (projRes.rows.length === 0) return res.status(404).json({ error: 'Project not found' });
    const project = projRes.rows[0];

    const commentsRes = await db.query(
      'SELECT * FROM comments WHERE project_id = $1 ORDER BY timestamp ASC',
      [project.id]
    );
    res.json({ comments: commentsRes.rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error fetching comments' });
  }
});

// Comments: Delete
app.delete('/api/projects/:code/comments/:id', authenticateToken, async (req, res) => {
  const { code, id } = req.params;

  try {
    const projRes = await db.query('SELECT * FROM projects WHERE code = $1', [code]);
    if (projRes.rows.length === 0) return res.status(404).json({ error: 'Project not found' });
    const project = projRes.rows[0];

    await db.query('DELETE FROM comments WHERE id = $1', [id]);
    
    // Broadcast via WS
    io.to(code).emit('comment-deleted', { id });

    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error deleting comment' });
  }
});

// ------------------- FILE WORKSPACE SYNC HELPERS -------------------
const fs = require('fs');
const fsPromises = fs.promises;
const { exec } = require('child_process');

async function getFilesRecursively(dir) {
  const dirents = await fsPromises.readdir(dir, { withFileTypes: true });
  const files = await Promise.all(dirents.map((dirent) => {
    const res = path.resolve(dir, dirent.name);
    return dirent.isDirectory() ? getFilesRecursively(res) : res;
  }));
  return Array.prototype.concat(...files);
}

async function syncDbToDisk(projectId, roomCode) {
  const dirPath = path.join(__dirname, 'temp_workspaces', roomCode);
  await fsPromises.mkdir(dirPath, { recursive: true });
  
  const filesRes = await db.query('SELECT * FROM files WHERE project_id = $1', [projectId]);
  for (const file of filesRes.rows) {
    const filePath = path.join(dirPath, file.path);
    await fsPromises.mkdir(path.dirname(filePath), { recursive: true });
    if (!file.path.endsWith('.keep')) {
      await fsPromises.writeFile(filePath, file.content || '');
    }
  }
}

async function syncDiskToDb(projectId, roomCode, socket) {
  try {
    const dirPath = path.join(__dirname, 'temp_workspaces', roomCode);
    if (!fs.existsSync(dirPath)) return;
    
    const diskFiles = await getFilesRecursively(dirPath);
    const dbFilesRes = await db.query('SELECT * FROM files WHERE project_id = $1', [projectId]);
    const dbFilesMap = new Map(dbFilesRes.rows.map(f => [f.path, f.content]));

    const diskPaths = new Set();

    for (const absPath of diskFiles) {
      const relPath = path.relative(dirPath, absPath).replace(/\\/g, '/');
      diskPaths.add(relPath);

      if (relPath.includes('.git/') || relPath.includes('node_modules/') || relPath.endsWith('.keep')) {
        continue;
      }

      const content = await fsPromises.readFile(absPath, 'utf8');
      if (!dbFilesMap.has(relPath)) {
        const fileId = uuidv4(); // --- Security Enhancement: Use UUID for IDs ---
        await db.query('INSERT INTO files (id, project_id, path, content) VALUES ($1, $2, $3, $4)', [fileId, projectId, relPath, content]);
        
        io.to(roomCode).emit('file-create', { path: relPath });
        io.to(roomCode).emit('code-change', { path: relPath, content });
      } else if (dbFilesMap.get(relPath) !== content) {
        await db.query('UPDATE files SET content = $1 WHERE project_id = $2 AND path = $3', [content, projectId, relPath]);
        io.to(roomCode).emit('code-change', { path: relPath, content });
      }
    }

    for (const dbFile of dbFilesRes.rows) {
      if (dbFile.path.endsWith('.keep')) continue;
      
      if (!diskPaths.has(dbFile.path)) {
        await db.query('DELETE FROM files WHERE project_id = $1 AND path = $2', [projectId, dbFile.path]);
        io.to(roomCode).emit('file-delete', { path: dbFile.path });
      }
    }
  } catch (err) {
    console.error('Error syncing disk to DB:', err.message);
  }
}

const clientCwds = new Map();

function getClientPromptPath(socketId, roomCode) {
  const relCwd = clientCwds.get(socketId) || '';
  const projName = 'workspace';
  return `C:\\GravityStudios\\${projName}${relCwd ? '\\' + relCwd.replace(/\//g, '\\') : ''}`;
}

function generateMockGeminiResponse(prompt, files, activeFilePath, activeFileContent) {
  const promptLower = prompt.toLowerCase();
  
  if (promptLower.includes('vibe code') || promptLower.includes('return only the raw code') || promptLower.includes('inject code')) {
    if (activeFileContent) {
      let code = activeFileContent.trim();
      if (code.includes('/*') || code.includes('//')) {
        return `// ✨ Optimised by Gemini Code Assist (Mock Mode)\n` + code;
      } else {
        return `/* ✨ Optimised by Gemini Code Assist (Mock Mode) */\n` + code;
      }
    }
    return `// No active file content to modify. Open a file to Vibe Code!`;
  }

  if (promptLower.includes('explain') || promptLower.includes('structure')) {
    const fileName = activeFilePath ? activeFilePath.split('/').pop() : 'the workspace';
    return `### 🤖 Gemini Code Explanation (${fileName})

This file is part of the Gravity Studios collaborative workspace. Here is a breakdown of the structural components:
1. **Modules & Imports**: Resolves active React hooks and Lucide icon components.
2. **State & Render Scope**: Coordinates state hooks to manage interactive dashboard tabs and components.
3. **Core Functionality**: Integrates socket-driven document sync and linter checks.

*Status: Fully optimized (Mock Mode).*`;
  }

  if (promptLower.includes('bug') || promptLower.includes('leak') || promptLower.includes('scan')) {
    const fileName = activeFilePath ? activeFilePath.split('/').pop() : 'the workspace';
    return `### 🔍 Gemini Code Quality & Bug Scan (${fileName})

Scanning codebase files...
- **Issue 1 (Optimization)**: Potential rendering redundancy detected. Recommend wrapping handlers in \`useCallback\`.
- **Issue 2 (Validation)**: Ensure WebSocket listeners check permissions before rendering state modifications.
- **Issue 3 (Typings)**: Ensure prop-types validation or TypeScript interface matches for passed properties.

*No critical errors detected. Score: 96% (Mock Mode).*`;
  }

  if (promptLower.includes('refactor') || promptLower.includes('optimize')) {
    return `### ⚡ Gemini Refactor Recommendations

Recommended optimizations:
1. **Functional Components**: Convert legacy declarations to modern ES6 arrow functions.
2. **Destructuring**: Use object destructuring to pull props cleanly.
3. **DRY Principle**: Consolidate network event routes into a shared service layer.

*Mock Mode refactoring suggestions generated successfully.*`;
  }

  return `🤖 **Gemini Code Assist (Mock Mode)**:
I received your request: "${prompt}".

Since no \`GEMINI_API_KEY\` environment key is set in the server's \`.env\` file, I am running in zero-config **Mock Mode**.
To connect me to live, state-of-the-art LLM brains, simply add your Gemini key to the backend \`.env\` file:
\`\`\`env
GEMINI_API_KEY="your_api_key_here"
\`\`\`

*How can I help you program today?*`;
}

// ------------------- WEBSOCKET REAL-TIME SYNC -------------------

// In-memory lookup: socket.id -> { userId, username, roomCode, isMuted, hasPermission, socketId }
const activeUsers = new Map();
// Cache of permissions: projectId -> { userId -> permission ('write' | 'read') }
const projectPermissions = new Map();
// Audio states: socket.id -> { isMuted: boolean, isSpeaking: boolean }
const audioStates = new Map();

io.on('connection', (socket) => {
  console.log(`🔌 Client connected: ${socket.id}`);

  // User Joins Collaboration Room
  socket.on('join-room', async ({ roomCode, user }) => {
    socket.join(roomCode);
    
    // Fetch user permission from database or project details
    let permission = 'write';
    let projectId = null;
    try {
      const projRes = await db.query('SELECT * FROM projects WHERE code = $1', [roomCode]);
      if (projRes.rows.length > 0) {
        const project = projRes.rows[0];
        projectId = project.id;
        // Owner is always write
        if (project.owner_id === user.id) {
          permission = 'write';
        } else {
          const collabRes = await db.query(
            'SELECT permission FROM project_collaborators WHERE project_id = $1 AND user_id = $2',
            [project.id, user.id]
          );
          if (collabRes.rows.length > 0) {
            permission = collabRes.rows[0].permission;
          }
        }
      }
    } catch (e) {
      console.error('Error fetching sockets joining permission', e);
    }
    
    const userData = {
      userId: user.id,
      username: user.username,
      roomCode,
      isMuted: false,
      hasPermission: permission === 'write',
      socketId: socket.id
    };
    
    activeUsers.set(socket.id, userData);
    audioStates.set(socket.id, { isMuted: false, isSpeaking: false });
    
    // Get all users in the same room
    const roomUsers = Array.from(activeUsers.values()).filter(u => u.roomCode === roomCode);
    
    // Broadcast user list to current room
    io.to(roomCode).emit('presence-update', roomUsers);
    
    // Fetch and initialize disk files sync
    if (projectId) {
      try {
        await syncDbToDisk(projectId, roomCode);
      } catch (e) {
        console.error('Error seeding workspace files to disk:', e.message);
      }
    }
    clientCwds.set(socket.id, '');

    // Tell the joining client their resolved permissions
    socket.emit('permission-resolved', { permission });
    
    console.log(`👤 User ${user.username} joined room ${roomCode} (${roomUsers.length} online)`);
  });

  // Client updates file path / file content
  socket.on('code-change', async ({ roomCode, projectId, path, content }) => {
    const user = activeUsers.get(socket.id);
    if (!user || !user.hasPermission) {
      return; // Ignore updates from read-only clients
    }

    // Broadcast change to everyone in the room except sender
    socket.to(roomCode).emit('code-change', { path, content, senderId: socket.id });

    // Save the file change to DB
    try {
      const existing = await db.query('SELECT id FROM files WHERE project_id = $1 AND path = $2', [projectId, path]);
      if (existing.rows.length > 0) {
        await db.query('UPDATE files SET content = $1 WHERE project_id = $2 AND path = $3', [content, projectId, path]);
      } else {
        await db.query('INSERT INTO files (id, project_id, path, content) VALUES ($1, $2, $3, $4)', [
          uuidv4(), // --- Security Enhancement: Use UUID for IDs ---
          projectId,
          path,
          content
        ]);
      }
      
      // Mirror to disk for terminal session
      const dirPath = require('path').join(__dirname, 'temp_workspaces', roomCode);
      const filePath = require('path').join(dirPath, path);
      await fsPromises.mkdir(require('path').dirname(filePath), { recursive: true });
      await fsPromises.writeFile(filePath, content || '');
    } catch (err) {
      console.error('Error auto-saving code-change to DB/disk:', err.message);
    }
  });

  // Client creates a file
  socket.on('file-create', async ({ roomCode, projectId, path }) => {
    const user = activeUsers.get(socket.id);
    if (!user || !user.hasPermission) return;
    
    try {
      const fileId = uuidv4(); // --- Security Enhancement: Use UUID for IDs ---
      await db.query('INSERT INTO files (id, project_id, path, content) VALUES ($1, $2, $3, $4)', [fileId, projectId, path, '']);
      
      // Mirror to disk
      const dirPath = require('path').join(__dirname, 'temp_workspaces', roomCode);
      const filePath = require('path').join(dirPath, path);
      await fsPromises.mkdir(require('path').dirname(filePath), { recursive: true });
      await fsPromises.writeFile(filePath, '');

      socket.to(roomCode).emit('file-create', { path });
    } catch (err) {
      console.error('Error creating file on ws/disk:', err.message);
    }
  });

  // Client deletes a file
  socket.on('file-delete', async ({ roomCode, projectId, path }) => {
    const user = activeUsers.get(socket.id);
    if (!user || !user.hasPermission) return;
    
    try {
      await db.query('DELETE FROM files WHERE project_id = $1 AND path = $2', [projectId, path]);

      // Mirror to disk
      const dirPath = require('path').join(__dirname, 'temp_workspaces', roomCode);
      const filePath = require('path').join(dirPath, path);
      if (fs.existsSync(filePath)) {
        await fsPromises.unlink(filePath);
      }

      socket.to(roomCode).emit('file-delete', { path });
    } catch (err) {
      console.error('Error deleting file on ws/disk:', err.message);
    }
  });

  // Group Chat Message
  socket.on('chat-message', ({ roomCode, sender, text }) => {
    io.to(roomCode).emit('chat-message', {
      sender,
      text,
      timestamp: new Date().toISOString()
    });
  });

  // Collaborative Paintboard Drawing sync
  socket.on('draw-line', ({ roomCode, coords }) => {
    socket.to(roomCode).emit('draw-line', coords);
  });

  // Client moves cursor
  socket.on('cursor-move', ({ roomCode, path, cursorState }) => {
    // cursorState = { lineNumber, column, selectionStartLineNumber, selectionStartColumn, username, userId, color }
    socket.to(roomCode).emit('cursor-move', { socketId: socket.id, path, cursorState });
  });

  // WebRTC Audio Signaling: route signals between peers in the same room
  socket.on('signal', ({ toSocketId, signal }) => {
    io.to(toSocketId).emit('signal', {
      fromSocketId: socket.id,
      signal
    });
  });

  // User changes speaking/mute status
  socket.on('audio-state-change', ({ roomCode, isMuted, isSpeaking }) => {
    const state = audioStates.get(socket.id) || {};
    state.isMuted = isMuted;
    state.isSpeaking = isSpeaking;
    audioStates.set(socket.id, state);

    // Also update presence user mute status in registry
    const uData = activeUsers.get(socket.id);
    if (uData) {
      uData.isMuted = isMuted;
    }
    
    // Broadcast updated audio details to RTCPeerConnection managers
    socket.to(roomCode).emit('audio-state-change', {
      socketId: socket.id,
      isMuted,
      isSpeaking
    });

    // Broadcast presence update so user listing updates mute status badge
    const roomUsers = Array.from(activeUsers.values()).filter(u => u.roomCode === roomCode);
    io.to(roomCode).emit('presence-update', roomUsers);
  });

  // ADMIN ACTION: Toggle user write permissions
  socket.on('admin-toggle-permission', async ({ roomCode, targetUserId, hasPermission }) => {
    const sender = activeUsers.get(socket.id);
    if (!sender) return;
    
    try {
      // Confirm sender is project owner
      const projRes = await db.query('SELECT * FROM projects WHERE code = $1', [roomCode]);
      if (projRes.rows.length === 0) return;
      const project = projRes.rows[0];
      
      if (project.owner_id !== sender.userId) {
        return; // Only owner is allowed
      }
      
      const newPerm = hasPermission ? 'write' : 'read';
      await db.query(
        'UPDATE project_collaborators SET permission = $1 WHERE project_id = $2 AND user_id = $3',
        [newPerm, project.id, targetUserId]
      );
      
      // Update in-memory active users
      for (const [sId, uData] of activeUsers.entries()) {
        if (uData.userId === targetUserId && uData.roomCode === roomCode) {
          uData.hasPermission = hasPermission;
          // Notify the specific target client of permission changes
          io.to(sId).emit('permission-changed', { permission: newPerm });
        }
      }
      
      // Broadcast updated user presence list to room
      const roomUsers = Array.from(activeUsers.values()).filter(u => u.roomCode === roomCode);
      io.to(roomCode).emit('presence-update', roomUsers);
      
    } catch (err) {
      console.error('Error toggling collaborator permissions:', err.message);
    }
  });

  // ADMIN ACTION: Mute/Unmute client mic
  socket.on('admin-mute-user', async ({ roomCode, targetUserId, isMuted }) => {
    const sender = activeUsers.get(socket.id);
    if (!sender) return;
    
    try {
      const projRes = await db.query('SELECT * FROM projects WHERE code = $1', [roomCode]);
      if (projRes.rows.length === 0) return;
      const project = projRes.rows[0];
      
      if (project.owner_id !== sender.userId) {
        return; // Only owner is allowed
      }
      
      // Find the socket corresponding to targetUserId
      for (const [sId, uData] of activeUsers.entries()) {
        if (uData.userId === targetUserId && uData.roomCode === roomCode) {
          // Tell target socket to mute itself
          io.to(sId).emit('admin-force-mute', { isMuted });
          
          // Update details
          uData.isMuted = isMuted;
        }
      }
      
      const roomUsers = Array.from(activeUsers.values()).filter(u => u.roomCode === roomCode);
      io.to(roomCode).emit('presence-update', roomUsers);
      
    } catch (err) {
      console.error('Error admin muting collaborator:', err.message);
    }
  });

  // Terminal Socket listeners
  socket.on('terminal-init', ({ roomCode }) => {
    socket.emit('terminal-output', { 
      output: `Microsoft Windows [Version 10.0]\r\n(c) Gravity Studios Corporation. All rights reserved.\r\n\r\n`,
      prompt: getClientPromptPath(socket.id, roomCode)
    });
  });

  socket.on('terminal-command', async ({ roomCode, projectId, command }) => {
    const user = activeUsers.get(socket.id);
    if (!user || !user.hasPermission) {
      socket.emit('terminal-output', { 
        output: `Permission Denied: Read-only access cannot run terminal shell commands.\r\n`,
        prompt: getClientPromptPath(socket.id, roomCode)
      });
      return;
    }

    const roomDir = path.resolve(__dirname, 'temp_workspaces', roomCode);
    const currentRel = clientCwds.get(socket.id) || '';
    const resolvedCwd = path.join(roomDir, currentRel);

    const cmdTrim = command.trim();

    if (cmdTrim === 'clear' || cmdTrim === 'cls') {
      socket.emit('terminal-output', { clear: true });
      socket.emit('terminal-output', { 
        output: '',
        prompt: getClientPromptPath(socket.id, roomCode)
      });
      return;
    }

    if (cmdTrim === 'cd' || cmdTrim.startsWith('cd ')) {
      if (cmdTrim === 'cd') {
        clientCwds.set(socket.id, '');
        socket.emit('terminal-output', { 
          output: '',
          prompt: getClientPromptPath(socket.id, roomCode)
        });
        return;
      }

      const target = cmdTrim.substring(3).trim();
      // --- Security Enhancement: Prevent path traversal in 'cd' ---
      const newPath = path.resolve(resolvedCwd, target);

      if (target.trim() === '..') {
        const parts = currentRel.split('/').filter(Boolean);
        parts.pop();
        clientCwds.set(socket.id, parts.join('/'));
        socket.emit('terminal-output', { 
          output: '',
          prompt: getClientPromptPath(socket.id, roomCode)
        });
        return;
      }

      // Ensure the new path is within the workspace directory
      if (newPath.startsWith(roomDir)) {
        if (fs.existsSync(newPath) && fs.statSync(newPath).isDirectory()) {
          const newRel = path.relative(roomDir, newPath).replace(/\\/g, '/');
          clientCwds.set(socket.id, newRel);
          socket.emit('terminal-output', { 
            output: '',
            prompt: getClientPromptPath(socket.id, roomCode)
          });
        } else {
          socket.emit('terminal-output', { 
            output: `\r\ncd : The system cannot find the path specified: "${target}"\r\n`,
            prompt: getClientPromptPath(socket.id, roomCode)
          });
        }
      } else {
        socket.emit('terminal-output', { 
          output: `\r\nAccess Denied: Path is outside workspace scope.\r\n`,
          prompt: getClientPromptPath(socket.id, roomCode)
        });
      }
      return;
    }

    // --- Intercept gemini commands if API Key is not set or is OpenRouter ---
    const isGeminiKeySet = process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'your_gemini_api_key_here' && process.env.GEMINI_API_KEY !== '';
    if (cmdTrim.startsWith('gemini')) {
      if (cmdTrim === 'gemini' || cmdTrim === 'gemini --help' || cmdTrim === 'gemini -h') {
        socket.emit('terminal-output', {
          output: `\r\nGemini CLI - Zero-Config Mock Interface\r\n\r\nUsage:\r\n  gemini <prompt>   Ask the local Gemini simulation a coding question.\r\n  gemini --help     Show this help screen.\r\n`,
          prompt: getClientPromptPath(socket.id, roomCode)
        });
        return;
      }

      // OpenRouter check
      if (isGeminiKeySet && process.env.GEMINI_API_KEY.startsWith('sk-or-v1-')) {
        const userPrompt = cmdTrim.substring(6).trim();
        socket.emit('terminal-output', { output: `\r\n🤖 [Gemini CLI - Querying OpenRouter...]\r\n` });
        
        try {
          const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${process.env.GEMINI_API_KEY}`,
              'HTTP-Referer': 'http://localhost:5173',
              'X-Title': 'Gravity Studios'
            },
            body: JSON.stringify({
              model: 'google/gemini-2.5-flash',
              messages: [{ role: 'user', content: userPrompt }],
              temperature: 0.2,
              max_tokens: 4096
            })
          });
          const data = await res.json();
          const replyText = data.choices?.[0]?.message?.content || 'No response returned.';
          socket.emit('terminal-output', {
            output: `\r\n${replyText}\r\n`,
            prompt: getClientPromptPath(socket.id, roomCode)
          });
        } catch (err) {
          socket.emit('terminal-output', {
            output: `\r\nError querying OpenRouter: ${err.message}\r\n`,
            prompt: getClientPromptPath(socket.id, roomCode)
          });
        }
        return;
      }

      // Fallback Mock Mode
      if (!isGeminiKeySet) {
        const userPrompt = cmdTrim.substring(6).trim();
        socket.emit('terminal-output', {
          output: `\r\n🤖 [Gemini CLI - Mock Mode]\r\nQuery: "${userPrompt}"\r\n\r\nResponse:\r\nGravity online. Since GEMINI_API_KEY is not defined in your server's .env file, I am answering in fallback simulator mode. Configure a key to unlock real-time LLM query streams.\r\n`,
          prompt: getClientPromptPath(socket.id, roomCode)
        });
        return;
      }
    }

    try {
      // --- Security Enhancement: Sanitize command to reduce risk ---
      // Disallow command chaining, piping, shell injection separators
      if (command.includes('&') || command.includes(';') || command.includes('|') || command.includes('`') || command.includes('$')) {
        socket.emit('terminal-output', { 
          output: `\r\nSecurity Error: Command contains forbidden shell syntax or chaining characters.\r\n`,
          prompt: getClientPromptPath(socket.id, roomCode)
        });
        return;
      }

      // Block dangerous utilities and server manipulation command words
      const lowerCmd = command.trim().toLowerCase();
      const dangerousWords = ['shutdown', 'format', 'reg', 'net ', 'taskkill', 'powershell', 'cmd', 'bash', 'ssh', 'wget', 'curl', 'nc ', 'netcat'];
      if (dangerousWords.some(bad => lowerCmd.startsWith(bad) || lowerCmd.includes(' ' + bad))) {
        socket.emit('terminal-output', { 
          output: `\r\nSecurity Error: The command you entered is forbidden for safety reasons.\r\n`,
          prompt: getClientPromptPath(socket.id, roomCode)
        });
        return;
      }

      // Inject local bin PATH and GEMINI_API_KEY for seamless shell usage
      const pathKey = Object.keys(process.env).find(k => k.toUpperCase() === 'PATH') || 'PATH';
      const currentPath = process.env[pathKey] || '';
      const localBin = path.join(__dirname, 'node_modules', '.bin');
      const extendedPath = `${localBin}${path.delimiter}${currentPath}`;

      const childEnv = { ...process.env, FORCE_COLOR: 'true' };
      childEnv[pathKey] = extendedPath;
      if (process.env.GEMINI_API_KEY) {
        childEnv.GEMINI_API_KEY = process.env.GEMINI_API_KEY;
      }

      const child = exec(command, { 
        cwd: resolvedCwd, 
        env: childEnv,
        timeout: 20000
      });

      child.stdout.on('data', (data) => {
        socket.emit('terminal-output', { output: data });
      });

      child.stderr.on('data', (data) => {
        socket.emit('terminal-output', { output: data });
      });

      child.on('close', async (code) => {
        await syncDiskToDb(projectId, roomCode, socket);
        socket.emit('terminal-output', { 
          output: '\r\n',
          prompt: getClientPromptPath(socket.id, roomCode)
        });
      });
    } catch (execErr) {
      socket.emit('terminal-output', { 
        output: `\r\nCommand execution error: ${execErr.message}\r\n`,
        prompt: getClientPromptPath(socket.id, roomCode)
      });
    }
  });

  // Clean disconnect
  socket.on('disconnect', () => {
    const user = activeUsers.get(socket.id);
    if (user) {
      const { roomCode, username } = user;
      activeUsers.delete(socket.id);
      audioStates.delete(socket.id);
      
      // Update room users
      const roomUsers = Array.from(activeUsers.values()).filter(u => u.roomCode === roomCode);
      io.to(roomCode).emit('presence-update', roomUsers);
      
      console.log(`🔌 Client disconnected: ${socket.id} (${username} left room ${roomCode})`);

      // Clean up temp directories if room becomes empty
      if (roomUsers.length === 0) {
        const roomDir = path.join(__dirname, 'temp_workspaces', roomCode);
        if (fs.existsSync(roomDir)) {
          try {
            fs.rmSync(roomDir, { recursive: true, force: true });
          } catch (rmErr) {
            console.error('Error cleaning up temp workspace:', rmErr.message);
          }
        }
      }
      clientCwds.delete(socket.id);
    }
  });
});

// Connect to DB and Start Server
(async () => {
  try {
    await db.connect();
    await db.initSchemas();

    // Spawn Python Linter microservice
    console.log('🔄 Spawning Python linter microservice...');
    const pythonProcess = spawn('python', [path.join(__dirname, 'linter.py')]);
    
    pythonProcess.stdout.on('data', (data) => {
      console.log(`[Python Output] ${data}`);
    });

    pythonProcess.stderr.on('data', (data) => {
      console.error(`[Python Error] ${data}`);
    });

    process.on('exit', () => {
      pythonProcess.kill();
    });

    server.listen(PORT, () => {
      console.log(`🚀 Server running on port ${PORT}`);
    });
  } catch (err) {
    console.error('❌ Server startup error:', err);
    process.exit(1);
  }
})();
