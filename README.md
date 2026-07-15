# 🌌 Gravity Studios — Collaborative Cloud IDE

[![React](https://img.shields.io/badge/Frontend-React%2018%20%2B%20Vite-61dafb?logo=react&logoColor=black)](https://react.dev/)
[![Express](https://img.shields.io/badge/Backend-Express.js%20%2B%20Node.js-339933?logo=node.js&logoColor=white)](https://expressjs.com/)
[![Socket.io](https://img.shields.io/badge/Realtime-Socket.io%20%2F%20WebSockets-010101?logo=socket.io)](https://socket.io/)
[![Database](https://img.shields.io/badge/Database-PostgreSQL%20%7C%20SQLite-4169e1?logo=postgresql)](https://www.postgresql.org/)
[![AI-Assistant](https://img.shields.io/badge/AI-Gemini%20Assistant-8e44ad?logo=google-gemini)](https://deepmind.google/technologies/gemini/)
[![License](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

**Gravity Studios** is a high-performance, real-time collaborative cloud IDE designed for remote developers, peer programmers, and technical teams. It integrates code editing, real-time synchronization, peer-to-peer audio communication, drawing canvases, sandboxed execution, database adapters, and interactive AI coding assistants under a unified, beautiful dark-themed environment.

https://github.com/user-attachments/assets/aac52b39-7914-4eea-ac63-808fd29ed1cf

---

## 🚀 Core Architectural Features

### 1. Real-Time Collaborative Coding
* **Conflict-Free Document Editing**: Powered by WebSockets to broadcast keystrokes instantly to all joined collaborators.
* **Presence & Telemetry**: Renders live avatars of online peers, tracks active file tabs, and overlays collaborative Monaco cursors with custom colors and names.
* **Granular Role Permissions**: The project owner can dynamically toggle read/write permissions for specific users on the fly.

### 2. P2P WebRTC Audio Channels
* **In-IDE Voice Rooms**: Direct peer-to-peer voice communication using WebRTC (no third-party apps required).
* **Mute & Voice Indicators**: Interactive mic toggles, speaking states, and user level badges. Admins can remotely mute collaborators if needed.

### 3. Integrated Gemini AI Code Assistant
* **AI Panel Chat**: Chat with Gemini directly inside the IDE to explain code, refactor lines, or scan for bugs.
* **One-Click Code Injector**: Automatically inserts generated code blocks directly into the active editor at the user's cursor position.
* **Automated File Creation**: A "Create File" command that parses AI-generated code snippets and automatically instantiates the file directly in the workspace explorer.
* **Zero-Config Fallback**: Automatic OpenRouter model mapping or mock simulation mode if no API keys are provided.

### 4. Sandboxed Cloud Terminal & Compilation
* **Isolated Environment**: Spawns terminal sessions that mirror workspaces on disk under segregated directories.
* **Execution & Traversals**: Full Windows command prompt/POSIX compatibility. Users can compile, run scripts, and execute shell tasks.
* **Path Traversal Security**: Validates all folder traversals (`cd ..`) to restrict terminal actions exclusively to the project workspace.
* **Command Sanitization**: Built-in blocklists for dangerous shell commands (`shutdown`, `netcat`, etc.) and chain piping tokens (`&&`, `|`, `;`) to ensure system stability.

### 5. Multi-Engine Database Layer
* **PostgreSQL Driver**: Standard relational storage database for production builds.
* **SQLite Fallback**: Automatically instantiates local sqlite files if PostgreSQL configurations are absent.
* **JSON Driver Fallback**: A pure Javascript-based database simulator that loads if native SQLite or Postgres libraries fail to bind, ensuring zero crashes on boot.

### 6. Interactive Drawing Canvas & Whiteboarding
* **Collaborative Painting**: Draw diagrams, sketch wireframes, and model software architecture with peers simultaneously on a shared paintboard tab.

### 7. AST Python Syntax Diagnostics
* **AST Syntax Checking**: Spawns an internal Python microservice check engine at boot using python `ast.parse` to identify syntax errors, warnings, and formatting issues.

---

## 🛠️ Technology Stack

| Layer | Technologies & Frameworks |
| :--- | :--- |
| **Frontend** | React 18, Vite, `@monaco-editor/react`, `framer-motion`, `lucide-react`, `socket.io-client`, `canvas-confetti` |
| **Backend** | Node.js, Express.js, `socket.io`, `jsonwebtoken` (JWT), `bcryptjs`, `archiver`, `express-validator`, `helmet` |
| **Databases** | PostgreSQL, SQLite 3, JSON Fallback File System |
| **Microservices** | Python 3 Abstract Syntax Tree (AST) Linter |

---

## 📐 System Architecture

Below is the conceptual flow of the interactive system:

```mermaid
graph TD
  A[React Frontend IDE Client] <-->|WebSockets / Realtime updates| B[Express.js / Socket.io Backend Server]
  A <-->|WebRTC Voice Signaling| B
  B <-->|Dual Adapter Driver| C[(PostgreSQL / SQLite / JSON Db)]
  B -->|Spawns Subprocess| D[Python 3 AST Syntax Diagnostic Service]
  B -->|Workspace Sync| E[Local Sandboxed File System]
  A -->|Direct Proxy Call| B
  B -->|Fetch Completions| F[Gemini API / OpenRouter AI]
```

---

## 🔧 Installation & Getting Started

### 📋 Prerequisites
* **Node.js** (v18 or higher recommended)
* **Python 3** (required for the AST compiler syntax checker)

### 💻 Step-by-Step Setup

1. **Clone the Repository**
   ```bash
   git clone https://github.com/yourusername/gravity-studios.git
   cd gravity-studios
   ```

2. **Install Dependencies**
   Run the utility script from the root folder to download dependencies for the workspace, backend, and frontend directories:
   ```bash
   npm run install:all
   ```

3. **Configure Environment Variables**
   Create a `.env` file in the `backend/` directory:
   ```env
   PORT=5000
   JWT_SECRET="generate_a_secure_random_hash_string"
   
   # Optional: PostgreSQL Database (Defaults to SQLite if omitted)
   DATABASE_URL="postgresql://username:password@localhost:5432/dbname"
   
   # Optional: Google Gemini or OpenRouter API Keys (Defaults to Mock simulation if omitted)
   GEMINI_API_KEY="sk-or-v1-..."
   ```

4. **Launch the IDE Workspace**
   Run the development servers concurrently:
   ```bash
   npm start
   ```
   * The **Frontend Web Client** will boot at: `http://localhost:5173/`
   * The **Backend WebSocket server** will boot at: `http://localhost:5000/`
   * The **Python Linter microservice** will spawn at: `http://localhost:8000/`

---

## 🔒 Security Implementations

* **HTTP Security Headers**: Express app utilizes `helmet` to strip headers and block malicious scripting attacks.
* **CORS Settings**: Restricts domain requests strictly to configuration arrays.
* **Input Validation**: Employs `express-validator` to parse and sanitize email inputs, username parameters, and passwords.
* **Terminal Shell Jailing**: Validates all directories prior to executing commands in terminal nodes, throwing warning alerts if users attempt path traversal.
* **JWT Encrypted Sessions**: Secure storage of session data, with password values salted and hashed via `bcryptjs`.

---

## 📄 License
This project is licensed under the **MIT License**. Check the LICENSE file for details.
