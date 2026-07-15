import React, { useState, useEffect, useRef } from 'react';
import { Sparkles, Terminal, Palette, ListTodo, AlertTriangle, Play, HelpCircle } from 'lucide-react';

export default function ExtensionSandbox({ extensionId }) {
  const [selectedExtension, setSelectedExtension] = useState(extensionId || 'todo');
  const iframeRef = useRef(null);
  const [statusMessage, setStatusMessage] = useState('Sandbox initialized.');

  useEffect(() => {
    if (extensionId) {
      setSelectedExtension(extensionId);
    }
  }, [extensionId]);

  // Extension Source Code Templates (HTML/JS)
  
  // Extension 1: Todo Lister
  const todoExtensionHTML = `
    <!DOCTYPE html>
    <html>
    <head>
      <style>
        body { font-family: sans-serif; background: #1e1e1e; color: #d4d4d4; padding: 15px; margin: 0; font-size: 13px; }
        .todo-item { background: #252526; padding: 8px; border-radius: 4px; margin-bottom: 6px; border-left: 3px solid #007acc; }
        .btn { background: #007acc; color: white; border: none; padding: 6px 10px; cursor: pointer; border-radius: 2px; }
        .btn:hover { background: #0062a3; }
      </style>
    </head>
    <body>
      <h3>Todo Comments Analyzer</h3>
      <p>Scans open file directories for "TODO:" tasks.</p>
      <button class="btn" onclick="requestScan()">Scan File Code</button>
      <div id="todos" style="margin-top: 15px;"></div>

      <script>
        function requestScan() {
          window.parent.postMessage({ type: 'GET_WORKSPACE_CONTENT' }, '*');
        }

        window.addEventListener('message', (event) => {
          if (event.data.type === 'WORKSPACE_CONTENT') {
            const code = event.data.content || '';
            const lines = code.split('\\n');
            const listContainer = document.getElementById('todos');
            listContainer.innerHTML = '';

            let found = false;
            lines.forEach((line, idx) => {
              if (line.toUpperCase().includes('TODO:')) {
                found = true;
                const match = line.match(/TODO:\\s*(.*)/i);
                const desc = match ? match[1] : line.trim();
                
                const div = document.createElement('div');
                div.className = 'todo-item';
                div.innerHTML = '<strong>Line ' + (idx + 1) + ':</strong> ' + desc;
                listContainer.appendChild(div);
              }
            });

            if (!found) {
              listContainer.innerHTML = '<div style="color: #858585;">No "TODO:" comments found in this file.</div>';
            }
            
            // Notify vscode
            window.parent.postMessage({ 
              type: 'SHOW_MESSAGE', 
              text: 'Todo Scan completed successfully!' 
            }, '*');
          }
        });
      </script>
    </body>
    </html>
  `;

  // Extension 2: Collaborative Paint
  const paintExtensionHTML = `
    <!DOCTYPE html>
    <html>
    <head>
      <style>
        body { font-family: sans-serif; background: #1e1e1e; color: #d4d4d4; padding: 10px; margin: 0; overflow: hidden; text-align: center; }
        canvas { background: white; border: 1px solid #3c3c3c; border-radius: 4px; cursor: crosshair; }
        .controls { display: flex; gap: 8px; justify-content: center; margin-top: 8px; }
        .color-btn { width: 18px; height: 18px; border-radius: 50%; border: 1px solid white; cursor: pointer; }
      </style>
    </head>
    <body>
      <h4 style="margin: 5px 0;">Collaborative Sketchpad</h4>
      <canvas id="canvas" width="220" height="240"></canvas>
      <div class="controls">
        <div class="color-btn" style="background: red;" onclick="setColor('red')"></div>
        <div class="color-btn" style="background: blue;" onclick="setColor('blue')"></div>
        <div class="color-btn" style="background: green;" onclick="setColor('green')"></div>
        <div class="color-btn" style="background: black;" onclick="setColor('black')"></div>
        <button onclick="clearCanvas()" style="font-size: 10px;">Clear</button>
      </div>

      <script>
        const canvas = document.getElementById('canvas');
        const ctx = canvas.getContext('2d');
        let drawing = false;
        let color = 'black';

        function setColor(c) { color = c; }
        function clearCanvas() { ctx.clearRect(0, 0, canvas.width, canvas.height); }

        canvas.addEventListener('mousedown', () => drawing = true);
        canvas.addEventListener('mouseup', () => drawing = false);
        canvas.addEventListener('mousemove', draw);

        function draw(e) {
          if (!drawing) return;
          const rect = canvas.getBoundingClientRect();
          const x = e.clientX - rect.left;
          const y = e.clientY - rect.top;

          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(x, y, 3, 0, Math.PI * 2);
          ctx.fill();
        }
      </script>
    </body>
    </html>
  `;

  // Extension 3: Terminal Calculator (Includes Crash test button)
  const calcExtensionHTML = `
    <!DOCTYPE html>
    <html>
    <head>
      <style>
        body { font-family: sans-serif; background: #1e1e1e; color: #d4d4d4; padding: 15px; margin: 0; font-size: 13px; }
        .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin-top: 10px; }
        button { background: #333333; color: white; border: 1px solid #444; padding: 8px; cursor: pointer; border-radius: 3px; font-size: 12px; }
        button:hover { background: #444; }
        .danger { background: #d9534f; border-color: #d43f3a; }
        .danger:hover { background: #c9302c; }
        input { grid-column: span 4; background: #252526; border: 1px solid #444; color: white; padding: 6px; text-align: right; font-size: 14px; }
      </style>
    </head>
    <body>
      <h3>Extension Sandbox Console</h3>
      <input id="display" type="text" readonly value="" />
      <div class="grid">
        <button onclick="press('7')">7</button><button onclick="press('8')">8</button><button onclick="press('9')">9</button><button onclick="press('/')">/</button>
        <button onclick="press('4')">4</button><button onclick="press('5')">5</button><button onclick="press('6')">6</button><button onclick="press('*')">*</button>
        <button onclick="press('1')">1</button><button onclick="press('2')">2</button><button onclick="press('3')">3</button><button onclick="press('-')">-</button>
        <button onclick="press('0')">0</button><button onclick="press('.')">.</button><button onclick="calc()">=</button><button onclick="press('+')">+</button>
        <button onclick="clearCalc()" style="grid-column: span 2;">C</button>
        <button onclick="triggerCrash()" class="danger" style="grid-column: span 2; font-weight: bold;">CRASH PLUGIN!</button>
      </div>

      <p style="font-size: 11px; color: #858585; margin-top: 12px;">
        💡 <strong>Crash Test:</strong> The red button runs an infinite loop inside this iframe. Observe that this extension freezes, but your main VS Code editor keeps working smoothly!
      </p>

      <script>
        const disp = document.getElementById('display');
        function press(val) { disp.value += val; }
        function clearCalc() { disp.value = ''; }
        function calc() {
          try {
            disp.value = eval(disp.value);
          } catch(e) {
            disp.value = 'Error';
          }
        }
        
        // This triggers an infinite CPU blocking loop (crashing only this container)
        function triggerCrash() {
          window.parent.postMessage({ 
            type: 'SHOW_MESSAGE', 
            text: '⚠️ Extension is starting infinite loop. Process will freeze!' 
          }, '*');
          
          setTimeout(() => {
            while (true) {
              // Infinite loop blocking main thread of this iframe
            }
          }, 500);
        }
      </script>
    </body>
    </html>
  `;

  // Get active source HTML doc based on selected extension
  const getIframeHTML = () => {
    switch (selectedExtension) {
      case 'todo':
        return todoExtensionHTML;
      case 'paint':
        return paintExtensionHTML;
      case 'calc':
        return calcExtensionHTML;
      default:
        return todoExtensionHTML;
    }
  };

  // Setup communication listener
  useEffect(() => {
    const handleMessage = (event) => {
      const { type, text } = event.data;

      if (type === 'SHOW_MESSAGE') {
        setStatusMessage(`[Notice] ${text}`);
        // Notify parent workspace
        console.log(`Plugin Message: ${text}`);
      }

      if (type === 'GET_WORKSPACE_CONTENT') {
        // Query the active workspace editor context
        const editorText = window.localStorage.getItem('temp_active_content') || '// Select a file tab to scan.';
        
        if (iframeRef.current) {
          iframeRef.current.contentWindow.postMessage({
            type: 'WORKSPACE_CONTENT',
            content: editorText
          }, '*');
        }
      }
    };

    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
    };
  }, []);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div className="sidebar-title">
        <span>Extension Sandbox</span>
      </div>

      <div className="sidebar-content" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 15 }}>
        
        <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>
          Extensions run in sandboxed iframe environments to prevent plugin crashes from freezing your primary workspace.
        </p>

        {/* Extensions Marketplace Selectors */}
        {!extensionId && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div 
              onClick={() => setSelectedExtension('todo')}
              style={{ 
                display: 'flex', 
                alignItems: 'center', 
                gap: 10, 
                padding: '8px 10px', 
                borderRadius: 4, 
                cursor: 'pointer',
                border: '1px solid var(--border-color)',
                backgroundColor: selectedExtension === 'todo' ? 'var(--bg-hover)' : 'transparent' 
              }}
            >
              <ListTodo size={15} style={{ color: '#007acc' }} />
              <div style={{ fontSize: 13, fontWeight: 500 }}>Todo Comments scan</div>
            </div>

            <div 
              onClick={() => setSelectedExtension('paint')}
              style={{ 
                display: 'flex', 
                alignItems: 'center', 
                gap: 10, 
                padding: '8px 10px', 
                borderRadius: 4, 
                cursor: 'pointer',
                border: '1px solid var(--border-color)',
                backgroundColor: selectedExtension === 'paint' ? 'var(--bg-hover)' : 'transparent' 
              }}
            >
              <Palette size={15} style={{ color: '#e91e63' }} />
              <div style={{ fontSize: 13, fontWeight: 500 }}>Collaborative Sketch</div>
            </div>

            <div 
              onClick={() => setSelectedExtension('calc')}
              style={{ 
                display: 'flex', 
                alignItems: 'center', 
                gap: 10, 
                padding: '8px 10px', 
                borderRadius: 4, 
                cursor: 'pointer',
                border: '1px solid var(--border-color)',
                backgroundColor: selectedExtension === 'calc' ? 'var(--bg-hover)' : 'transparent' 
              }}
            >
              <Terminal size={15} style={{ color: '#4caf50' }} />
              <div style={{ fontSize: 13, fontWeight: 500 }}>Sandbox Console</div>
            </div>
          </div>
        )}

        {/* Sandbox Status Indicator */}
        <div style={{ backgroundColor: 'rgba(0,122,204,0.1)', borderLeft: '3px solid var(--accent-color)', padding: 8, fontSize: 11, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: 6 }}>
          <AlertTriangle size={12} style={{ color: 'var(--accent-color)' }} />
          <span style={{ textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>
            {statusMessage}
          </span>
        </div>

        {/* Sandboxed Extension Runner Container */}
        <div style={{ flex: 1, height: 350, border: '1px solid var(--border-color)', borderRadius: 4, overflow: 'hidden', backgroundColor: '#1e1e1e' }}>
          <iframe
            ref={iframeRef}
            sandbox="allow-scripts"
            srcDoc={getIframeHTML()}
            style={{ width: '100%', height: '100%', border: 'none' }}
            title="Plugin Sandbox Container"
          />
        </div>

      </div>
    </div>
  );
}
