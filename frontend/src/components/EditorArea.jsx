import React, { useEffect, useRef, useState } from 'react';
import Editor, { DiffEditor, useMonaco } from '@monaco-editor/react';
import { SpellCheck, CheckCheck, RefreshCw } from 'lucide-react';

// Developer/Coding lexicon for spell checking
const VALID_WORDS = new Set([
  // Programming structures
  'const', 'let', 'var', 'function', 'class', 'import', 'export', 'default', 'return', 'if', 'else', 'for', 'while', 'switch',
  'case', 'break', 'continue', 'try', 'catch', 'finally', 'throw', 'new', 'this', 'typeof', 'instanceof', 'void', 'delete',
  'in', 'of', 'async', 'await', 'yield', 'debugger', 'package', 'private', 'protected', 'public', 'static', 'interface', 'extends',
  'implements', 'enum', 'true', 'false', 'null', 'undefined', 'nan', 'arguments', 'window', 'document', 'console', 'log', 'error',
  'warn', 'info', 'dir', 'table', 'trace', 'assert', 'clear', 'count', 'time', 'timeEnd', 'group', 'groupEnd', 'profile', 'profileEnd',
  // React & Web terms
  'react', 'state', 'effect', 'ref', 'context', 'reducer', 'callback', 'memo', 'props', 'div', 'span', 'button', 'input', 'label',
  'form', 'select', 'option', 'textarea', 'style', 'classname', 'onclick', 'onchange', 'onsubmit', 'onload', 'onerror', 'api',
  'fetch', 'axios', 'socket', 'websocket', 'webrtc', 'http', 'https', 'url', 'uri', 'path', 'route', 'router', 'auth', 'login',
  'signup', 'logout', 'user', 'project', 'collaborator', 'permission', 'admin', 'host', 'client', 'server', 'db', 'database',
  'postgres', 'sqlite', 'mongodb', 'mysql', 'redis', 'query', 'schema', 'commit', 'git', 'push', 'pull', 'clone', 'branch',
  // Common vocabulary
  'hello', 'world', 'calculate', 'sum', 'add', 'subtract', 'multiply', 'divide', 'result', 'value', 'data', 'json', 'xml',
  'string', 'number', 'boolean', 'array', 'object', 'symbol', 'map', 'set', 'list', 'tree', 'node', 'file', 'folder', 'workspace',
  'editor', 'code', 'theme', 'dark', 'light', 'dracula', 'monokai', 'github', 'prettier', 'spell', 'check', 'lens', 'discord',
  'voice', 'mute', 'audio', 'stream', 'peer', 'connection', 'signal', 'active', 'presence', 'collaborative', 'version', 'history',
  'offline', 'sync', 'assistant', 'vibe'
]);

export default function EditorArea({
  isDiffView,
  originalContent,
  modifiedContent,
  filePath,
  content,
  onChange,
  permission,
  activeTheme,
  socket,
  roomCode,
  remoteCursors,
  spellCheckEnabled = true,
  errorLensEnabled = true,
  comments = [],
  onValidationErrors
}) {
  const monaco = useMonaco();
  const editorRef = useRef(null);
  const monacoRef = useRef(null);
  const decorationsRef = useRef([]);
  const cursorDecorationsRef = useRef([]);
  const commentsDecorationsRef = useRef([]);

  const [pythonErrors, setPythonErrors] = useState([]);
  const [fontSize, setFontSize] = useState(14);
  const [lineWrap, setLineWrap] = useState('on');
  const [minimapEnabled, setMinimapEnabled] = useState(true);

  // Fetch real syntax errors from Python linter service
  useEffect(() => {
    if (isDiffView || !content || getLanguage(filePath) !== 'python') {
      setPythonErrors([]);
      return;
    }

    const delay = setTimeout(async () => {
      try {
        const res = await fetch('http://localhost:5000/api/lint', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${localStorage.getItem('token')}`
          },
          body: JSON.stringify({ code: content, language: 'python' })
        });
        if (res.ok) {
          const data = await res.json();
          setPythonErrors(data.errors || []);
        }
      } catch (err) {
        console.error('Linter error:', err);
      }
    }, 600);

    return () => clearTimeout(delay);
  }, [content, filePath, isDiffView]);

  useEffect(() => {
    if (onValidationErrors) {
      onValidationErrors(pythonErrors);
    }
  }, [pythonErrors, onValidationErrors]);

  // Resolve language based on file extension
  const getLanguage = (path) => {
    if (!path) return 'javascript';
    const ext = path.split('.').pop().toLowerCase();
    switch (ext) {
      case 'js':
      case 'jsx':
        return 'javascript';
      case 'ts':
      case 'tsx':
        return 'typescript';
      case 'html':
        return 'html';
      case 'css':
        return 'css';
      case 'json':
        return 'json';
      case 'md':
        return 'markdown';
      case 'py':
        return 'python';
      default:
        return 'javascript';
    }
  };

  const getMonacoTheme = (theme) => {
    switch (theme) {
      case 'theme-dark-plus':
        return 'vs-dark';
      case 'theme-light-plus':
        return 'light';
      default:
        return theme; // Custom registered theme names match the theme classes
    }
  };

  // Configure custom themes
  useEffect(() => {
    if (!monaco) return;

    // Dracula Theme definition
    monaco.editor.defineTheme('theme-dracula', {
      base: 'vs-dark',
      inherit: true,
      rules: [
        { token: '', foreground: 'f8f8f2', background: '282a36' },
        { token: 'comment', foreground: '6272a4', fontStyle: 'italic' },
        { token: 'keyword', foreground: 'ff79c6' },
        { token: 'string', foreground: 'f1fa8c' },
        { token: 'number', foreground: 'bd93f9' },
        { token: 'regexp', foreground: '50fa7b' },
        { token: 'type', foreground: '8be9fd' },
        { token: 'class', foreground: '50fa7b' },
        { token: 'function', foreground: '50fa7b' }
      ],
      colors: {
        'editor.background': '#282a36',
        'editor.foreground': '#f8f8f2',
        'editor.lineHighlightBackground': '#44475a',
        'editorCursor.foreground': '#f8f8f0',
        'editor.selectionBackground': '#44475a'
      }
    });

    // Monokai Theme definition
    monaco.editor.defineTheme('theme-monokai', {
      base: 'vs-dark',
      inherit: true,
      rules: [
        { token: '', foreground: 'f8f8f2', background: '272822' },
        { token: 'comment', foreground: '75715e', fontStyle: 'italic' },
        { token: 'keyword', foreground: 'f92672' },
        { token: 'string', foreground: 'e6db74' },
        { token: 'number', foreground: 'ae81ff' },
        { token: 'type', foreground: '66d9ef', fontStyle: 'italic' },
        { token: 'class', foreground: 'a6e22e' },
        { token: 'function', foreground: 'a6e22e' }
      ],
      colors: {
        'editor.background': '#272822',
        'editor.foreground': '#f8f8f2',
        'editor.lineHighlightBackground': '#3e3d32',
        'editorCursor.foreground': '#f8f8f0',
        'editor.selectionBackground': '#49483e'
      }
    });

    // GitHub Dark Theme definition
    monaco.editor.defineTheme('theme-github-dark', {
      base: 'vs-dark',
      inherit: true,
      rules: [
        { token: '', foreground: 'c9d1d9', background: '0d1117' },
        { token: 'comment', foreground: '8b949e', fontStyle: 'italic' },
        { token: 'keyword', foreground: 'ff7b72' },
        { token: 'string', foreground: 'a5d6ff' },
        { token: 'number', foreground: '79c0ff' },
        { token: 'type', foreground: 'ff7b72' },
        { token: 'class', foreground: 'd29922' },
        { token: 'function', foreground: 'd29922' }
      ],
      colors: {
        'editor.background': '#0d1117',
        'editor.foreground': '#c9d1d9',
        'editor.lineHighlightBackground': '#161b22',
        'editorCursor.foreground': '#58a6ff',
        'editor.selectionBackground': '#30363d'
      }
    });

    // One Dark Pro Theme definition
    monaco.editor.defineTheme('theme-one-dark', {
      base: 'vs-dark',
      inherit: true,
      rules: [
        { token: '', foreground: 'abb2bf', background: '282c34' },
        { token: 'comment', foreground: '5c6370', fontStyle: 'italic' },
        { token: 'keyword', foreground: 'c678dd' },
        { token: 'string', foreground: '98c379' },
        { token: 'number', foreground: 'd19a66' },
        { token: 'type', foreground: 'e5c07b' },
        { token: 'class', foreground: 'e5c07b' },
        { token: 'function', foreground: '61afef' }
      ],
      colors: {
        'editor.background': '#282c34',
        'editor.foreground': '#abb2bf',
        'editor.lineHighlightBackground': '#2c313c',
        'editorCursor.foreground': '#528bff',
        'editor.selectionBackground': '#3e4451'
      }
    });

    // Custom CSS style for wavy spellchecking lines
    const styleEl = document.createElement('style');
    styleEl.innerHTML = `
      .spell-check-error {
        text-decoration: underline wavy #ff5555 1.5px !important;
      }
      .error-lens-inline-message {
        color: #ff5555;
        font-size: 12px;
        opacity: 0.7;
        font-style: italic;
        padding-left: 20px;
        pointer-events: none;
      }
      .warn-lens-inline-message {
        color: #ffb86c;
        font-size: 12px;
        opacity: 0.7;
        font-style: italic;
        padding-left: 20px;
        pointer-events: none;
      }
      .comment-glyph-margin {
        background: #007acc;
        border-radius: 50%;
        width: 8px !important;
        height: 8px !important;
        margin-left: 4px;
        margin-top: 4px;
        cursor: pointer;
      }
      .comment-line-highlight {
        background: rgba(0, 122, 204, 0.05);
      }
      .remote-cursor-widget {
        width: 2px !important;
        position: absolute;
        pointer-events: none;
        z-index: 10;
      }
      .remote-cursor-tooltip {
        position: absolute;
        top: -18px;
        left: 2px;
        background-color: var(--accent-color);
        color: white;
        font-size: 9px;
        padding: 1px 4px;
        border-radius: 2px;
        white-space: nowrap;
        pointer-events: none;
        opacity: 0.95;
        z-index: 100;
        font-family: var(--code-font);
      }
    `;
    document.head.appendChild(styleEl);
  }, [monaco]);

  const handleEditorDidMount = (editor, monacoInstance) => {
    editorRef.current = editor;
    monacoRef.current = monacoInstance;

    // Track local cursor position changes and broadcast them
    editor.onDidChangeCursorPosition((e) => {
      if (!socket || !roomCode) return;
      const selection = editor.getSelection();
      socket.emit('cursor-move', {
        roomCode,
        path: filePath,
        cursorState: {
          lineNumber: e.position.lineNumber,
          column: e.position.column,
          selectionStartLineNumber: selection.selectionStartLineNumber,
          selectionStartColumn: selection.selectionStartColumn,
          color: getRandomColorForUser(socket.id)
        }
      });
    });

    // Run initial diagnostics on editor open
    runQualityOfLifeTools();
  };

  // Helper color map for users cursors
  const getRandomColorForUser = (socketId) => {
    let hash = 0;
    for (let i = 0; i < socketId.length; i++) {
      hash = socketId.charCodeAt(i) + ((hash << 5) - hash);
    }
    const colors = ['#f44336', '#4caf50', '#2196f3', '#ff9800', '#9c27b0', '#e91e63', '#00abc0'];
    return colors[Math.abs(hash) % colors.length];
  };

  // Run Error Lens + Spell Checker
  const runQualityOfLifeTools = () => {
    if (!editorRef.current || !monacoRef.current) return;
    const model = editorRef.current.getModel();
    if (!model) return;

    const codeText = model.getValue();
    const lines = codeText.split('\n');
    const newDecorations = [];

    const activeErrors = [...pythonErrors];
    
    // JS mock rules (only if JS/TS)
    if (getLanguage(filePath) !== 'python') {
      lines.forEach((lineText, idx) => {
        const lineNum = idx + 1;
        let errMsg = '';
        let isWarn = false;

        if (lineText.includes('console.log') && !lineText.includes(')')) {
          errMsg = 'Unclosed parentheses on console statement';
        } else if (lineText.trim().startsWith('const ') && !lineText.includes('=')) {
          errMsg = 'Constant declarations must be initialized';
        } else if (lineText.includes('function') && !lineText.includes('(') && !lineText.includes('=')) {
          errMsg = 'Function definition requires parameter brackets';
          isWarn = true;
        } else if (lineText.includes('import') && !lineText.includes('from') && !lineText.includes('`') && !lineText.includes('"') && !lineText.includes("'")) {
          errMsg = 'Malformed import statement';
        }

        if (errMsg) {
          activeErrors.push({
            line: lineNum,
            column: 1,
            message: errMsg,
            severity: isWarn ? 'warning' : 'error'
          });
        }
      });
    }

    // Apply inline error lens messages
    if (errorLensEnabled) {
      activeErrors.forEach(err => {
        const isWarn = err.severity === 'warning';
        newDecorations.push({
          range: new monacoRef.current.Range(err.line, 1, err.line, (lines[err.line - 1] || '').length + 1),
          options: {
            isWholeLine: false,
            after: {
              content: `      • ${err.message}`,
              inlineClassName: isWarn ? 'warn-lens-inline-message' : 'error-lens-inline-message'
            }
          }
        });
      });
    }

    // --- 2. NATIVE SPELL CHECKER (Wavy underlines) ---
    if (spellCheckEnabled) {
      const wordRegex = /\b[a-zA-Z]{3,15}\b/g;
      let match;
      while ((match = wordRegex.exec(codeText)) !== null) {
        const word = match[0];
        const lowerWord = word.toLowerCase();

        if (!VALID_WORDS.has(lowerWord)) {
          const position = model.getPositionAt(match.index);
          newDecorations.push({
            range: new monacoRef.current.Range(
              position.lineNumber,
              position.column,
              position.lineNumber,
              position.column + word.length
            ),
            options: {
              className: 'spell-check-error',
              hoverMessage: { value: `Spelling warning: "${word}"` }
            }
          });
        }
      }
    }

    decorationsRef.current = editorRef.current.deltaDecorations(
      decorationsRef.current,
      newDecorations
    );
  };

  // Run on content or settings update
  useEffect(() => {
    if (!isDiffView) {
      runQualityOfLifeTools();
    }
  }, [content, filePath, isDiffView, pythonErrors, spellCheckEnabled, errorLensEnabled]);

  // Sync Comments decorations in Monaco
  useEffect(() => {
    if (!editorRef.current || !monacoRef.current || isDiffView) return;

    const newCommentDecs = [];
    const activeFileComments = comments.filter(c => c.file_path === filePath);

    activeFileComments.forEach(c => {
      newCommentDecs.push({
        range: new monacoRef.current.Range(c.line_number, 1, c.line_number, 1),
        options: {
          isWholeLine: true,
          glyphMarginClassName: 'comment-glyph-margin',
          glyphMarginHoverMessage: { value: `💬 [${c.author}]: ${c.comment_text}` },
          className: 'comment-line-highlight'
        }
      });
    });

    commentsDecorationsRef.current = editorRef.current.deltaDecorations(
      commentsDecorationsRef.current,
      newCommentDecs
    );
  }, [comments, filePath, isDiffView]);

  // Prettier Formatting script
  const formatDocument = () => {
    if (!editorRef.current) return;
    const model = editorRef.current.getModel();
    if (!model) return;

    const raw = model.getValue();
    
    // Perform simple AST formatting rules (Standard formatting layout)
    let formatted = raw
      // Normalize spacing around equals, operators
      .replace(/([^=])\s*=\s*([^=])/g, '$1 = $2')
      // Ensure spaces around blocks
      .replace(/\{\s*/g, ' { ')
      .replace(/\s*\}/g, ' } ')
      // Fix missing semicolons on declarations
      .replace(/(const|let|var)\s+(\w+)\s*=\s*(.+?)(;?\n)/g, '$1 $2 = $3;\n')
      // Format double spaces
      .replace(/[ \t]+/g, ' ')
      // Restore indentation lines
      .split('\n')
      .map(line => {
        let trimmed = line.trim();
        if (trimmed.startsWith('}')) return trimmed; // Let structure alignment handle indent
        return trimmed;
      })
      .join('\n');

    // Super simple indent calculator
    let indentLevel = 0;
    const lines = formatted.split('\n');
    const indentedLines = lines.map(line => {
      let trimmed = line.trim();
      if (trimmed.startsWith('}')) {
        indentLevel = Math.max(0, indentLevel - 1);
      }
      const space = '  '.repeat(indentLevel);
      if (trimmed.endsWith('{') || trimmed.endsWith('(') || trimmed.endsWith('[')) {
        indentLevel++;
      }
      return space + trimmed;
    });

    const finalResult = indentedLines.join('\n');
    
    if (finalResult !== raw) {
      onChange(finalResult);
    }
  };

  // Render Remote Cursors
  useEffect(() => {
    if (!editorRef.current || !monacoRef.current || isDiffView) return;

    const newCursorDecs = [];

    Object.entries(remoteCursors).forEach(([sId, data]) => {
      // Draw remote cursor only if editing the same active file
      if (data.path !== filePath || !data.cursorState) return;

      const { lineNumber, column, color } = data.cursorState;
      const username = data.cursorState.username || `User_${sId.substring(0,4)}`;

      newCursorDecs.push({
        range: new monacoRef.current.Range(lineNumber, column, lineNumber, column),
        options: {
          className: 'remote-cursor-widget',
          before: {
            content: username,
            inlineClassName: 'remote-cursor-tooltip'
          }
        }
      });
    });

    cursorDecorationsRef.current = editorRef.current.deltaDecorations(
      cursorDecorationsRef.current,
      newCursorDecs
    );
  }, [remoteCursors, filePath, isDiffView]);

  if (isDiffView) {
    return (
      <DiffEditor
        original={originalContent}
        modified={modifiedContent}
        language={getLanguage(filePath)}
        theme={getMonacoTheme(activeTheme)}
        options={{
          readOnly: true,
          minimap: { enabled: false },
          scrollBeyondLastLine: false,
          fontSize: fontSize,
          fontFamily: 'Fira Code',
          bracketPairColorization: { enabled: true }
        }}
      />
    );
  }

  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', backgroundColor: 'var(--bg-editor)' }}>
      
      {/* Refined Editor Action Bar */}
      <div style={{ 
        height: 34, 
        backgroundColor: 'var(--bg-sidebar)', 
        borderBottom: '1px solid var(--border-color)', 
        display: 'flex', 
        alignItems: 'center', 
        justifyContent: 'space-between', 
        padding: '0 12px',
        userSelect: 'none'
      }}>
        {/* Left Side: File Metadata & Language Tag */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 11, fontWeight: 'bold', color: 'var(--text-main)', opacity: 0.8 }}>
            {filePath ? filePath.split('/').pop() : 'untitled'}
          </span>
          <span style={{ 
            fontSize: 9, 
            fontWeight: 'bold', 
            textTransform: 'uppercase',
            backgroundColor: 'rgba(255,255,255,0.06)',
            padding: '2px 6px',
            borderRadius: 3,
            color: 'var(--accent-color)'
          }}>
            {getLanguage(filePath)}
          </span>
        </div>

        {/* Right Side: Options and Actions */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          {/* Spell check status */}
          {spellCheckEnabled && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 10, color: '#4caf50' }}>
              <SpellCheck size={11} />
              <span>Spellcheck Active</span>
            </div>
          )}

          {/* Minimap Toggle */}
          <button 
            onClick={() => setMinimapEnabled(!minimapEnabled)}
            style={{ 
              padding: '2px 6px', 
              fontSize: 10, 
              backgroundColor: 'transparent',
              border: '1px solid var(--border-color)',
              color: 'var(--text-main)'
            }}
          >
            Minimap: {minimapEnabled ? 'On' : 'Off'}
          </button>

          {/* Wrap Toggle */}
          <button 
            onClick={() => setLineWrap(lineWrap === 'on' ? 'off' : 'on')}
            style={{ 
              padding: '2px 6px', 
              fontSize: 10, 
              backgroundColor: 'transparent',
              border: '1px solid var(--border-color)',
              color: 'var(--text-main)'
            }}
          >
            Wrap: {lineWrap === 'on' ? 'On' : 'Off'}
          </button>

          {/* Font size controller */}
          <div style={{ display: 'flex', alignItems: 'center', border: '1px solid var(--border-color)', borderRadius: 3, overflow: 'hidden' }}>
            <button 
              onClick={() => setFontSize(Math.max(10, fontSize - 1))}
              style={{ padding: '2px 6px', fontSize: 10, backgroundColor: 'transparent', border: 'none', color: 'var(--text-main)' }}
            >-</button>
            <span style={{ fontSize: 10, padding: '0 4px', backgroundColor: 'rgba(255,255,255,0.02)', color: 'var(--text-main)', minWidth: 28, textAlign: 'center' }}>
              {fontSize}px
            </span>
            <button 
              onClick={() => setFontSize(Math.min(24, fontSize + 1))}
              style={{ padding: '2px 6px', fontSize: 10, backgroundColor: 'transparent', border: 'none', color: 'var(--text-main)' }}
            >+</button>
          </div>

          {/* Formatter */}
          <button 
            onClick={formatDocument} 
            disabled={permission !== 'write'}
            style={{ 
              padding: '3px 8px', 
              fontSize: 10, 
              display: 'flex', 
              alignItems: 'center', 
              gap: 4, 
              backgroundColor: 'var(--accent-color)' 
            }}
            title="Auto-format indentation and braces"
          >
            <RefreshCw size={10} /> Format
          </button>
        </div>
      </div>

      {/* Editor Container */}
      <div style={{ flex: 1 }}>
        <Editor
          height="100%"
          language={getLanguage(filePath)}
          value={content}
          theme={getMonacoTheme(activeTheme)}
          onChange={(val) => onChange(val || '')}
          onMount={handleEditorDidMount}
          options={{
            readOnly: permission !== 'write',
            fontSize: fontSize,
            fontFamily: 'Fira Code',
            minimap: { enabled: minimapEnabled },
            lineNumbers: 'on',
            glyphMargin: true,
            scrollBeyondLastLine: false,
            automaticLayout: true,
            tabSize: 2,
            wordWrap: lineWrap,
            cursorBlinking: 'smooth',
            cursorSmoothCaretAnimation: 'on',
            smoothScrolling: true,
            bracketPairColorization: { enabled: true },
            guides: { bracketPairs: true }
          }}
        />
      </div>
    </div>
  );
}
