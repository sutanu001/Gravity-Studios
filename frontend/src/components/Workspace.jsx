import React, { useState, useEffect, useRef } from 'react';
import { io } from 'socket.io-client';
import { 
  Folder, GitBranch, Sparkles, Volume2, Settings, Code, Copy, 
  Check, PhoneOff, Users, Mic, MicOff, ShieldAlert, MonitorUp, Eye, Radio, MessageSquare,
  CheckSquare, Palette, Calculator, Terminal
} from 'lucide-react';
import EditorArea from './EditorArea.jsx';
import GitPanel from './GitPanel.jsx';
import GeminiPanel from './GeminiPanel.jsx';
import AudioPanel from './AudioPanel.jsx';
import ExtensionSandbox from './ExtensionSandbox.jsx';

export default function Workspace({
  user,
  token,
  backendUrl,
  projectData,
  projectCode,
  onLeave,
  activeTheme,
  onChangeTheme,
  geminiKey,
  onOpenSettings
}) {
  const [activeTab, setActiveTab] = useState('explorer'); // 'explorer' | 'git' | 'extensions' | 'audio' | 'settings'
  const [files, setFiles] = useState(projectData.files || []);
  const [activeFilePath, setActiveFilePath] = useState(projectData.files?.[0]?.path || '');
  const [openTabs, setOpenTabs] = useState(projectData.files?.[0] ? [projectData.files[0].path] : []);
  const [presenceUsers, setPresenceUsers] = useState([]);
  const [myPermission, setMyPermission] = useState(projectData.permission || 'write');
  
  // Editor and WS State
  const socketRef = useRef(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  
  // UI States
  const [showRightProfileOverlay, setShowRightProfileOverlay] = useState(false);
  const [fileInputPath, setFileInputPath] = useState('');
  const [showFileInput, setShowFileInput] = useState(false);

  // Advanced Git tracking states
  const [gitCommits, setGitCommits] = useState([]);
  const [gitDiffFile, setGitDiffFile] = useState(null); // File to show in diff view
  const [gitDiffOriginalContent, setGitDiffOriginalContent] = useState('');
  const [gitDiffModifiedContent, setGitDiffModifiedContent] = useState('');
  const [gitStagedFiles, setGitStagedFiles] = useState([]);
  const [gitUnstagedFiles, setGitUnstagedFiles] = useState([]);
  
  // Audio chat states
  const [audioConnected, setAudioConnected] = useState(false);
  const [myMicMuted, setMyMicMuted] = useState(false);
  const [remoteAudios, setRemoteAudios] = useState([]); // List of { socketId, username, stream, isMuted, isSpeaking }
  
  // Shared edit markers (cursors)
  const [remoteCursors, setRemoteCursors] = useState({}); // { socketId: { path, cursorState } }

  // Comments state
  const [comments, setComments] = useState([]);
  const [newCommentText, setNewCommentText] = useState('');
  const [newCommentLine, setNewCommentLine] = useState(1);

  // Extensions configuration state
  const [spellCheckEnabled, setSpellCheckEnabled] = useState(localStorage.getItem('ext_spellcheck') !== 'false');
  const [errorLensEnabled, setErrorLensEnabled] = useState(localStorage.getItem('ext_errorlens') !== 'false');

  // Group Chat state
  const [chatMessages, setChatMessages] = useState([]);
  const [chatInput, setChatInput] = useState('');

  // Whiteboard state
  const canvasRef = useRef(null);
  const isDrawingRef = useRef(false);
  const lastXRef = useRef(0);
  const lastYRef = useRef(0);
  const [brushColor, setBrushColor] = useState('#007acc');

  // Directory Explorer states
  const [expandedDirs, setExpandedDirs] = useState({ 'src': true });
  const [createType, setCreateType] = useState('file'); // 'file' | 'folder'
  const [createParentPath, setCreateParentPath] = useState('');
  const [createName, setCreateName] = useState('');

  // Marketplace Extensions State
  const [installedExtensions, setInstalledExtensions] = useState(() => {
    const saved = localStorage.getItem('installed_extensions');
    return saved ? JSON.parse(saved) : ['spellcheck', 'errorlens', 'todo'];
  });

  const [extensionSearch, setExtensionSearch] = useState('');
  const [installedOpen, setInstalledOpen] = useState(true);
  const [recommendedOpen, setRecommendedOpen] = useState(true);

  // Welcome onboarding overlay animation states
  const [showWelcome, setShowWelcome] = useState(true);
  const [welcomeProgress, setWelcomeProgress] = useState(0);
  const [welcomeFade, setWelcomeFade] = useState(false);

  // Terminal and Panel States
  const [showBottomPanel, setShowBottomPanel] = useState(true);
  const [activePanelTab, setActivePanelTab] = useState('terminal'); // 'terminal' | 'problems' | 'output'
  const [terminalHistory, setTerminalHistory] = useState([]);
  const [terminalInput, setTerminalInput] = useState('');
  const [commandHistory, setCommandHistory] = useState([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [currentPrompt, setCurrentPrompt] = useState('C:\\GravityStudios\\workspace');
  const [validationErrors, setValidationErrors] = useState([]);
  const [outputLogs, setOutputLogs] = useState([
    '[info] Welcome to Gravity Studios Editor output console.',
    '[info] Active Workspace Environment initialized.',
    '[info] Linter proxy running on port 5000.'
  ]);

  const terminalBottomRef = useRef(null);

  // Welcome loader timer effect
  useEffect(() => {
    const interval = setInterval(() => {
      setWelcomeProgress(prev => {
        if (prev >= 100) {
          clearInterval(interval);
          setTimeout(() => {
            setWelcomeFade(true);
            setTimeout(() => {
              setShowWelcome(false);
            }, 600);
          }, 300);
          return 100;
        }
        return prev + 4;
      });
    }, 35);
    return () => clearInterval(interval);
  }, []);

  // Initial connection
  useEffect(() => {
    const socket = io(backendUrl);
    socketRef.current = socket;

    socket.on('connect', () => {
      setWsConnected(true);
      socket.emit('join-room', { roomCode: projectCode, user });
    });

    socket.on('disconnect', () => {
      setWsConnected(false);
    });

    // Real-time synchronization listeners
    socket.on('presence-update', (users) => {
      setPresenceUsers(users);
    });

    socket.on('project-deleted', () => {
      alert('The project host has deleted this workspace. You are being redirected back to the dashboard.');
      onLeave();
    });

    socket.on('terminal-output', (data) => {
      if (data.clear) {
        setTerminalHistory([]);
        return;
      }
      if (data.output) {
        setTerminalHistory(prev => [...prev, data.output]);
      }
      if (data.prompt) {
        setCurrentPrompt(data.prompt);
      }
    });

    socket.on('permission-resolved', ({ permission }) => {
      setMyPermission(permission);
    });

    socket.on('permission-changed', ({ permission }) => {
      setMyPermission(permission);
      // Alert user if permission is downgraded
      if (permission === 'read') {
        alert('Your edit access has been changed to Read-Only by the admin.');
      } else {
        alert('Your edit access has been restored to Write.');
      }
    });

    socket.on('admin-force-mute', ({ isMuted }) => {
      setMyMicMuted(isMuted);
      alert(isMuted ? 'You have been muted by the host.' : 'You have been unmuted by the host.');
    });

    socket.on('code-change', ({ path, content, senderId }) => {
      setFiles(prev => prev.map(f => f.path === path ? { ...f, content } : f));
    });

    socket.on('file-create', ({ path }) => {
      setFiles(prev => {
        if (prev.some(f => f.path === path)) return prev;
        return [...prev, { path, content: '' }];
      });
    });

    socket.on('file-delete', ({ path }) => {
      setFiles(prev => prev.filter(f => f.path !== path));
      setOpenTabs(prev => prev.filter(t => t !== path));
      setActiveFilePath(prev => prev === path ? '' : prev);
    });

    socket.on('cursor-move', ({ socketId, path, cursorState }) => {
      setRemoteCursors(prev => ({
        ...prev,
        [socketId]: { path, cursorState }
      }));
    });

    socket.on('comment-added', (newComment) => {
      setComments(prev => [...prev, newComment]);
    });

    socket.on('comment-deleted', ({ id }) => {
      setComments(prev => prev.filter(c => c.id !== id));
    });

    socket.on('chat-message', (msg) => {
      setChatMessages(prev => [...prev, msg]);
    });

    socket.on('draw-line', (coords) => {
      drawRemoteLine(coords);
    });

    // Fetch commit history & comments on load
    fetchCommits();
    fetchComments();

    return () => {
      socket.disconnect();
    };
  }, [projectCode]);

  // Terminal connection and auto-scroll handlers
  useEffect(() => {
    if (wsConnected && socketRef.current) {
      socketRef.current.emit('terminal-init', { roomCode: projectCode });
      setOutputLogs(prev => [...prev, `[info] Connected to live sharing room ${projectCode}.`]);
    }
  }, [wsConnected, projectCode]);

  useEffect(() => {
    if (terminalBottomRef.current) {
      terminalBottomRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [terminalHistory]);

  const fetchCommits = async () => {
    try {
      const res = await fetch(`${backendUrl}/api/projects/${projectCode}/commits`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      setGitCommits(data.commits || []);
    } catch (e) {
      console.error('Error fetching commits:', e);
    }
  };

  // Parse flat file list into nested folder tree
  const buildFileTree = (fileList) => {
    const root = { name: 'root', type: 'folder', children: [] };
    fileList.forEach(file => {
      const parts = file.path.split('/');
      let current = root;
      parts.forEach((part, index) => {
        const isLast = index === parts.length - 1;
        let child = current.children.find(c => c.name === part);
        if (!child) {
          child = {
            name: part,
            path: parts.slice(0, index + 1).join('/'),
            type: isLast ? 'file' : 'folder',
            children: isLast ? undefined : []
          };
          current.children.push(child);
        }
        if (!isLast) {
          current = child;
        }
      });
    });
    const sortTree = (node) => {
      if (node.children) {
        node.children.sort((a, b) => {
          if (a.type !== b.type) {
            return a.type === 'folder' ? -1 : 1;
          }
          return a.name.localeCompare(b.name);
        });
        node.children.forEach(sortTree);
      }
    };
    sortTree(root);
    return root.children;
  };

  const toggleFolder = (dirPath) => {
    setExpandedDirs(prev => ({ ...prev, [dirPath]: !prev[dirPath] }));
  };

  const handleCreateItem = async (e) => {
    e.preventDefault();
    if (!createName.trim()) return;

    let filePath = createName.trim();
    if (createParentPath) {
      filePath = `${createParentPath}/${filePath}`;
    }

    if (createType === 'folder') {
      filePath = `${filePath}/.keep`; // Placeholder file to create directories
    }

    socketRef.current.emit('file-create', { 
      roomCode: projectCode, 
      projectId: projectData.project.id, 
      path: filePath 
    });

    // Optimistically update local state so the creator sees the file immediately
    setFiles(prev => {
      if (prev.some(f => f.path === filePath)) return prev;
      return [...prev, { path: filePath, content: '' }];
    });

    // If it's a real file (not a .keep placeholder), open it in a tab
    if (createType === 'file') {
      setOpenTabs(prev => Array.from(new Set([...prev, filePath])));
      setActiveFilePath(filePath);
    }

    setCreateName('');
    setShowFileInput(false);
  };

  // Collaborative Drawing whiteboard handlers
  const drawRemoteLine = ({ x1, y1, x2, y2, color }) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  };

  const startDrawing = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    lastXRef.current = e.clientX - rect.left;
    lastYRef.current = e.clientY - rect.top;
    isDrawingRef.current = true;
  };

  const drawLocal = (e) => {
    if (!isDrawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.beginPath();
    ctx.strokeStyle = brushColor;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.moveTo(lastXRef.current, lastYRef.current);
    ctx.lineTo(x, y);
    ctx.stroke();

    if (socketRef.current) {
      socketRef.current.emit('draw-line', {
        roomCode: projectCode,
        coords: {
          x1: lastXRef.current,
          y1: lastYRef.current,
          x2: x,
          y2: y,
          color: brushColor
        }
      });
    }

    lastXRef.current = x;
    lastYRef.current = y;
  };

  const stopDrawing = () => {
    isDrawingRef.current = false;
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#252526';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
  };

  // Group chat handlers
  const handleSendChatMessage = (e) => {
    e.preventDefault();
    if (!chatInput.trim()) return;

    if (socketRef.current) {
      socketRef.current.emit('chat-message', {
        roomCode: projectCode,
        sender: user.username,
        text: chatInput.trim()
      });
    }
    setChatInput('');
  };

  const toggleInstallExtension = (id) => {
    setInstalledExtensions(prev => {
      let next;
      if (prev.includes(id)) {
        next = prev.filter(x => x !== id);
        if (activeTab === id) setActiveTab('explorer');
      } else {
        next = [...prev, id];
      }
      localStorage.setItem('installed_extensions', JSON.stringify(next));
      return next;
    });
  };

  // Whiteboard Canvas Auto-Resizer on open
  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas) {
      canvas.width = canvas.parentElement.clientWidth;
      canvas.height = canvas.parentElement.clientHeight;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#252526';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
  }, [activeTab]);

  const renderFileTree = (nodes) => {
    return nodes.map(node => {
      const isFolder = node.type === 'folder';
      const isExpanded = expandedDirs[node.path];

      if (node.name === '.keep') return null;

      if (isFolder) {
        return (
          <div key={node.path} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <div 
              style={{ 
                display: 'flex', 
                alignItems: 'center', 
                justifyContent: 'space-between',
                padding: '4px 6px',
                borderRadius: 3,
                cursor: 'pointer',
                fontSize: 13,
                color: 'var(--text-main)'
              }}
              className="file-node"
              onClick={() => toggleFolder(node.path)}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ fontSize: 9, color: 'var(--text-muted)', width: 8, display: 'inline-block' }}>{isExpanded ? '▼' : '▶'}</span>
                <Folder size={13} style={{ color: '#ffb86c' }} />
                <strong style={{ fontWeight: 500 }}>{node.name}</strong>
              </span>
              
              <div className="folder-actions" style={{ display: 'flex', gap: 4 }}>
                <button 
                  onClick={(e) => { 
                    e.stopPropagation(); 
                    setCreateParentPath(node.path); 
                    setCreateType('file');
                    setShowFileInput(true);
                  }}
                  style={{ padding: '0 4px', fontSize: 10, background: 'transparent', border: 'none', color: 'var(--text-muted)' }}
                  title="New File in Folder"
                >
                  +📄
                </button>
                <button 
                  onClick={(e) => { 
                    e.stopPropagation(); 
                    setCreateParentPath(node.path); 
                    setCreateType('folder');
                    setShowFileInput(true);
                  }}
                  style={{ padding: '0 4px', fontSize: 10, background: 'transparent', border: 'none', color: 'var(--text-muted)' }}
                  title="New Folder in Folder"
                >
                  +📁
                </button>
              </div>
            </div>
            
            {isExpanded && node.children && (
              <div style={{ paddingLeft: 12, borderLeft: '1px solid rgba(255,255,255,0.05)', display: 'flex', flexDirection: 'column', gap: 2 }}>
                {renderFileTree(node.children)}
              </div>
            )}
          </div>
        );
      } else {
        const isActive = activeFilePath === node.path && !gitDiffFile;
        return (
          <div 
            key={node.path} 
            className={`file-node ${isActive ? 'active' : ''}`}
            onClick={() => handleTabOpen(node.path)}
            style={{ 
              display: 'flex', 
              alignItems: 'center', 
              justifyContent: 'space-between',
              padding: '4px 6px',
              borderRadius: 3,
              cursor: 'pointer',
              fontSize: 13,
              paddingLeft: 22
            }}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Code size={13} style={{ color: '#007acc' }} />
              {node.name}
            </span>
            <button 
              onClick={(e) => { e.stopPropagation(); handleDeleteFile(node.path); }} 
              style={{ padding: '0 4px', background: 'transparent', border: 'none', color: 'var(--text-muted)', fontSize: 10 }}
              title="Delete File"
            >
              ×
            </button>
          </div>
        );
      }
    });
  };


  const fetchComments = async () => {
    try {
      const res = await fetch(`${backendUrl}/api/projects/${projectCode}/comments`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      setComments(data.comments || []);
    } catch (e) {
      console.error('Error fetching comments:', e);
    }
  };

  const handleAddComment = async (e) => {
    e.preventDefault();
    if (!newCommentText.trim() || !activeFilePath) return;

    try {
      const res = await fetch(`${backendUrl}/api/projects/${projectCode}/comments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          filePath: activeFilePath,
          lineNumber: newCommentLine,
          commentText: newCommentText.trim()
        })
      });
      if (res.ok) {
        setNewCommentText('');
        fetchComments();
      }
    } catch (e) {
      console.error('Error adding comment:', e);
    }
  };

  const handleDeleteComment = async (commentId) => {
    try {
      await fetch(`${backendUrl}/api/projects/${projectCode}/comments/${commentId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      fetchComments();
    } catch (e) {
      console.error('Error deleting comment:', e);
    }
  };

  const handleCopyCode = () => {
    navigator.clipboard.writeText(projectCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  // File system interactions
  const handleCreateFile = async (e) => {
    e.preventDefault();
    if (!fileInputPath.trim()) return;
    const cleanPath = fileInputPath.trim();
    
    // Send to server via websocket
    socketRef.current.emit('file-create', { 
      roomCode: projectCode, 
      projectId: projectData.project.id, 
      path: cleanPath 
    });

    setFiles(prev => {
      if (prev.some(f => f.path === cleanPath)) return prev;
      return [...prev, { path: cleanPath, content: '' }];
    });
    setOpenTabs(prev => Array.from(new Set([...prev, cleanPath])));
    setActiveFilePath(cleanPath);
    setFileInputPath('');
    setShowFileInput(false);
  };

  const handleDeleteFile = (pathToDelete) => {
    if (!window.confirm(`Delete ${pathToDelete}?`)) return;

    socketRef.current.emit('file-delete', {
      roomCode: projectCode,
      projectId: projectData.project.id,
      path: pathToDelete
    });

    setFiles(prev => prev.filter(f => f.path !== pathToDelete));
    setOpenTabs(prev => prev.filter(t => t !== pathToDelete));
    if (activeFilePath === pathToDelete) {
      const remaining = openTabs.filter(t => t !== pathToDelete);
      setActiveFilePath(remaining[remaining.length - 1] || '');
    }
  };

  // Caching files locally to support Offline Sync
  useEffect(() => {
    if (files && files.length > 0) {
      localStorage.setItem(`local_cache_files_${projectCode}`, JSON.stringify(files));
    }
  }, [files, projectCode]);

  // Caching active file content to support Extension Sandbox queries
  useEffect(() => {
    const activeFile = files.find(f => f.path === activeFilePath);
    if (activeFile) {
      localStorage.setItem('temp_active_content', activeFile.content);
    } else {
      localStorage.setItem('temp_active_content', '');
    }
  }, [activeFilePath, files]);

  // Sync offline modifications back when WebSocket re-connects
  useEffect(() => {
    if (wsConnected && socketRef.current && files && files.length > 0) {
      // Re-emit current state of all files to keep server and peers synced
      files.forEach(f => {
        socketRef.current.emit('code-change', {
          roomCode: projectCode,
          projectId: projectData.project.id,
          path: f.path,
          content: f.content
        });
      });
    }
  }, [wsConnected]);

  const handleLocalCodeChange = (path, content) => {
    // Update local files
    setFiles(prev => prev.map(f => f.path === path ? { ...f, content } : f));
    
    // Broadcast change if connected, otherwise we rely on the reconnection auto-sync
    if (socketRef.current && wsConnected) {
      socketRef.current.emit('code-change', {
        roomCode: projectCode,
        projectId: projectData.project.id,
        path,
        content
      });
    }
  };

  const handleTabOpen = (path) => {
    setOpenTabs(prev => Array.from(new Set([...prev, path])));
    setActiveFilePath(path);
    setGitDiffFile(null); // Return to editor from diff view
  };

  const handleTabClose = (path, e) => {
    e.stopPropagation();
    const remaining = openTabs.filter(t => t !== path);
    setOpenTabs(remaining);
    if (activeFilePath === path) {
      setActiveFilePath(remaining[remaining.length - 1] || '');
    }
  };

  // Git committing
  const handleCommitProject = async (commitMessage) => {
    const snapshotObj = files.reduce((acc, f) => {
      acc[f.path] = f.content;
      return acc;
    }, {});

    try {
      const res = await fetch(`${backendUrl}/api/projects/${projectCode}/commit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ message: commitMessage, files: snapshotObj })
      });
      if (res.ok) {
        fetchCommits();
        return true;
      }
    } catch (err) {
      console.error('Error committing changes:', err);
    }
    return false;
  };

  const handleShowDiff = (file) => {
    setGitDiffFile(file.path);
    // Find original from last commit
    let original = '';
    if (gitCommits.length > 0) {
      try {
        const snap = JSON.parse(gitCommits[0].snapshot);
        original = snap[file.path] || '';
      } catch (e) {
        original = '';
      }
    }
    setGitDiffOriginalContent(original);
    setGitDiffModifiedContent(file.content);
  };

  // Admin controls
  const handleAdminTogglePermission = (userId, currentPerm) => {
    const newPermVal = currentPerm !== 'write';
    socketRef.current.emit('admin-toggle-permission', {
      roomCode: projectCode,
      targetUserId: userId,
      hasPermission: newPermVal
    });
  };

  const handleAdminToggleMute = (userId, currentMute) => {
    const nextMuteVal = !currentMute;
    socketRef.current.emit('admin-mute-user', {
      roomCode: projectCode,
      targetUserId: userId,
      isMuted: nextMuteVal
    });
  };

  // Extensions filtering based on search input and installation state
  const getFilteredExtensions = () => {
    const query = extensionSearch.toLowerCase().trim();
    const matches = ALL_EXTENSIONS.filter(ext => 
      ext.name.toLowerCase().includes(query) || 
      ext.description.toLowerCase().includes(query) ||
      ext.publisher.toLowerCase().includes(query)
    );

    const installed = matches.filter(ext => 
      ext.type === 'installed-fixed' || 
      installedExtensions.includes(ext.id)
    );

    const recommended = matches.filter(ext => 
      ext.type !== 'installed-fixed' && 
      !installedExtensions.includes(ext.id)
    );

    return { installed, recommended };
  };

  const { installed: filteredInstalled, recommended: filteredRecommended } = getFilteredExtensions();

  const renderExtensionItem = (ext, isInstalled) => {
    const isFixed = ext.type === 'installed-fixed';
    const isSpell = ext.id === 'spellcheck';
    const isLens = ext.id === 'errorlens';
    const isActiveSpell = spellCheckEnabled;
    const isActiveLens = errorLensEnabled;

    return (
      <div 
        key={ext.id} 
        style={{ 
          display: 'flex', 
          gap: 12, 
          padding: '10px 14px', 
          borderBottom: '1px solid #2d2d2d', 
          alignItems: 'flex-start',
          backgroundColor: 'transparent',
          position: 'relative'
        }}
        className="extension-item-hover"
      >
        <div style={{
          width: 38,
          height: 38,
          borderRadius: 4,
          backgroundColor: ext.color,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'white',
          fontSize: 16,
          fontWeight: 'bold',
          textShadow: '0 1px 3px rgba(0,0,0,0.3)',
          flexShrink: 0
        }}>
          {ext.iconLetter}
        </div>

        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: '#d4d4d4', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>
              {ext.name}
            </span>
          </div>

          <p style={{ fontSize: 11, color: '#858585', margin: 0, textOverflow: 'ellipsis', overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', lineHeight: '14px' }}>
            {ext.description}
          </p>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
            <span style={{ fontSize: 10, color: '#858585' }}>{ext.publisher}</span>
            
            <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              {isInstalled ? (
                <>
                  {isSpell && (
                    <span style={{ fontSize: 9, color: isActiveSpell ? '#4caf50' : '#858585', marginRight: 4 }}>
                      {isActiveSpell ? 'Active' : 'Disabled'}
                    </span>
                  )}
                  {isLens && (
                    <span style={{ fontSize: 9, color: isActiveLens ? '#4caf50' : '#858585', marginRight: 4 }}>
                      {isActiveLens ? 'Active' : 'Disabled'}
                    </span>
                  )}
                  <button 
                    onClick={() => {
                      if (isSpell) {
                        const val = !spellCheckEnabled;
                        setSpellCheckEnabled(val);
                        localStorage.setItem('ext_spellcheck', val.toString());
                      } else if (isLens) {
                        const val = !errorLensEnabled;
                        setErrorLensEnabled(val);
                        localStorage.setItem('ext_errorlens', val.toString());
                      } else if (!isFixed) {
                        toggleInstallExtension(ext.id);
                      }
                    }}
                    style={{ 
                      background: 'transparent', 
                      border: 'none', 
                      color: '#858585', 
                      cursor: 'pointer', 
                      fontSize: 12,
                      padding: 0
                    }}
                    title={isFixed ? "System extension" : "Click to toggle or uninstall"}
                  >
                    ⚙️
                  </button>
                </>
              ) : (
                <button
                  onClick={() => {
                    if (ext.type === 'installable') {
                      toggleInstallExtension(ext.id);
                    } else {
                      alert(`Installing general marketplace plugin "${ext.name}" inside workspace...`);
                      toggleInstallExtension(ext.id);
                    }
                  }}
                  style={{
                    backgroundColor: '#007acc',
                    color: 'white',
                    border: 'none',
                    fontSize: 10,
                    padding: '2px 8px',
                    borderRadius: 2,
                    fontWeight: 'bold',
                    cursor: 'pointer'
                  }}
                >
                  Install
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  };

  const handleLocalDownload = async () => {
    try {
      const res = await fetch(`${backendUrl}/api/projects/${projectCode}/download`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) throw new Error('Download request failed');
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `${projectData.project.name.replace(/[^a-zA-Z0-9-_]/g, '_')}.zip`);
      document.body.appendChild(link);
      link.click();
      link.parentNode.removeChild(link);
    } catch (err) {
      alert('Failed to download project: ' + err.message);
    }
  };

  const handleLocalDelete = async () => {
    if (!window.confirm('Are you sure you want to permanently delete this project? This will erase all project files, commits, and comments. This action is irreversible.')) return;
    try {
      const res = await fetch(`${backendUrl}/api/projects/${projectCode}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        onLeave();
      } else {
        const data = await res.json();
        alert(data.error || 'Failed to delete project');
      }
    } catch (err) {
      console.error('Delete project error:', err);
    }
  };

  const handleTerminalSubmit = (e) => {
    e.preventDefault();
    if (!terminalInput.trim()) {
      setTerminalHistory(prev => [...prev, `\r\n`]);
      setTerminalInput('');
      return;
    }

    const command = terminalInput.trim();
    setCommandHistory(prev => [...prev, command]);
    setHistoryIndex(-1);

    // Print command typed to log history
    setTerminalHistory(prev => [...prev, ` ${command}\r\n`]);

    if (socketRef.current) {
      socketRef.current.emit('terminal-command', {
        roomCode: projectCode,
        projectId: projectData.project.id,
        command
      });
    }

    setTerminalInput('');
  };

  const handleTerminalKeyDown = (e) => {
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (commandHistory.length === 0) return;
      const nextIdx = historyIndex === -1 ? commandHistory.length - 1 : Math.max(0, historyIndex - 1);
      setHistoryIndex(nextIdx);
      setTerminalInput(commandHistory[nextIdx]);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (historyIndex === -1) return;
      const nextIdx = historyIndex + 1;
      if (nextIdx >= commandHistory.length) {
        setHistoryIndex(-1);
        setTerminalInput('');
      } else {
        setHistoryIndex(nextIdx);
        setTerminalInput(commandHistory[nextIdx]);
      }
    }
  };

  // Render components
  return (
    <div className="workspace-layout">
      {showWelcome && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: '100vw',
          height: '100vh',
          backgroundColor: '#1e1e1e',
          background: 'radial-gradient(circle, #252526 0%, #0d1117 100%)',
          zIndex: 9999,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 20,
          opacity: welcomeFade ? 0 : 1,
          transition: 'opacity 0.6s cubic-bezier(0.4, 0, 0.2, 1)',
          pointerEvents: welcomeFade ? 'none' : 'auto'
        }}>
          {/* Animated Glowing Logo */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 80,
            height: 80,
            borderRadius: '50%',
            backgroundColor: 'rgba(0, 122, 204, 0.1)',
            border: '2px solid var(--accent-color)',
            boxShadow: '0 0 30px rgba(0, 122, 204, 0.4)',
            animation: 'pulse-glow 2s infinite ease-in-out',
            marginBottom: 10
          }}>
            <Code size={36} style={{ color: 'var(--accent-color)', animation: 'float-logo 3s infinite ease-in-out' }} />
          </div>

          {/* Titles */}
          <div style={{ textAlign: 'center' }}>
            <h2 style={{ fontSize: 22, fontWeight: 700, color: 'white', margin: '0 0 6px 0', letterSpacing: 0.5 }}>
              Gravity Studios
            </h2>
            <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: 0 }}>
              Synchronizing collaborative room assets...
            </p>
          </div>

          {/* Progress Bar Container */}
          <div style={{
            width: 240,
            height: 4,
            backgroundColor: 'rgba(255,255,255,0.05)',
            borderRadius: 2,
            overflow: 'hidden',
            marginTop: 10
          }}>
            <div style={{
              width: `${welcomeProgress}%`,
              height: '100%',
              backgroundColor: 'var(--accent-color)',
              boxShadow: '0 0 8px var(--accent-color)',
              transition: 'width 0.08s linear'
            }} />
          </div>

          {/* Progress label */}
          <span style={{ fontSize: 10, fontFamily: 'monospace', color: 'var(--text-muted)' }}>
            {welcomeProgress}%
          </span>
        </div>
      )}
      {/* Title Bar */}
      <div className="title-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Code size={18} style={{ color: '#007acc' }} />
          <span style={{ fontWeight: 600 }}>{projectData.project.name}</span>
          <span style={{ color: 'var(--text-muted)' }}>— Edit Code</span>
        </div>

        {/* 6-Digit Invitation Box */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div className="title-bar-center" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
            <span>Invite Code: <strong>{projectCode}</strong></span>
            <button onClick={handleCopyCode} className="secondary" style={{ padding: '2px 6px', display: 'flex', alignItems: 'center', gap: 4 }}>
              {copiedCode ? <Check size={12} style={{ color: '#4caf50' }} /> : <Copy size={12} />}
            </button>
          </div>
          {myPermission === 'read' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 4, color: '#f48771', fontSize: 11, backgroundColor: 'rgba(244,135,113,0.15)', padding: '2px 8px', borderRadius: 3 }}>
              <ShieldAlert size={12} /> Read-Only
            </div>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          {/* Active users overlay toggler */}
          <div 
            onClick={() => setShowRightProfileOverlay(!showRightProfileOverlay)} 
            style={{ position: 'relative', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, color: showRightProfileOverlay ? 'var(--accent-color)' : 'var(--text-main)' }}
          >
            <Users size={16} />
            <span style={{ fontWeight: 'bold' }}>{presenceUsers.length}</span>
          </div>

          {/* Download project directly inside workspace */}
          <button 
            onClick={handleLocalDownload} 
            className="secondary" 
            style={{ padding: '3px 10px', fontSize: 11, display: 'flex', alignItems: 'center', gap: 4 }}
            title="Download full project as ZIP"
          >
            Download ZIP
          </button>

          {/* Delete project directly inside workspace if owned by user */}
          {projectData.project.owner_id === user.id && (
            <button 
              onClick={handleLocalDelete} 
              style={{ padding: '3px 10px', fontSize: 11, backgroundColor: '#ff5555', border: 'none' }}
              title="Permanently delete project workspace"
            >
              Delete
            </button>
          )}

          <button onClick={onLeave} className="secondary" style={{ padding: '3px 10px', fontSize: 11 }}>
            Dashboard
          </button>
        </div>
      </div>

      {/* Floating Right Profiles Box */}
      {showRightProfileOverlay && (
        <div className="floating-profiles">
          <div style={{ padding: '8px 12px', borderBottom: '1px solid var(--border-color)', fontWeight: 'bold', fontSize: 12, backgroundColor: 'var(--titlebar-bg)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>Active Collaborators</span>
            <button onClick={() => setShowRightProfileOverlay(false)} className="secondary" style={{ padding: '1px 5px', fontSize: 10 }}>Close</button>
          </div>
          <div style={{ maxHeight: 300, overflowY: 'auto' }}>
            {presenceUsers.map(pUser => {
              const isOwner = projectData.project.owner_id === pUser.userId;
              const isMe = pUser.userId === user.id;
              const isCurrentOwnerMe = projectData.project.owner_id === user.id;
              
              return (
                <div key={pUser.socketId} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 12px', borderBottom: '1px solid var(--border-color)', fontSize: 13 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <div style={{ width: 10, height: 10, borderRadius: '50%', backgroundColor: pUser.hasPermission ? '#4caf50' : '#ff9800' }}></div>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      {pUser.username} {isMe ? '(you)' : ''}
                      {pUser.isMuted && <MicOff size={11} style={{ color: '#ff9800' }} />}
                    </span>
                    {isOwner && <span style={{ fontSize: 9, backgroundColor: 'rgba(0,122,204,0.15)', color: '#007acc', padding: '1px 4px', borderRadius: 2 }}>Admin</span>}
                  </div>
                  
                  <div style={{ display: 'flex', gap: 6 }}>
                    {/* Self Mute Action Button */}
                    {isMe && (
                      <button 
                        onClick={() => setMyMicMuted(!myMicMuted)}
                        style={{ 
                          padding: '2px 6px', 
                          fontSize: 10, 
                          backgroundColor: myMicMuted ? '#ff9800' : 'var(--accent-color)', 
                          display: 'flex', 
                          alignItems: 'center', 
                          gap: 3 
                        }}
                        title={myMicMuted ? 'Click to unmute my microphone' : 'Click to mute my microphone'}
                      >
                        {myMicMuted ? <MicOff size={10} /> : <Mic size={10} />}
                        <span>{myMicMuted ? 'Muted' : 'Mute'}</span>
                      </button>
                    )}

                    {/* Admin controls: visible only to project creator */}
                    {isCurrentOwnerMe && !isMe && (
                      <>
                        {/* Permission toggle */}
                        <button 
                          onClick={() => handleAdminTogglePermission(pUser.userId, pUser.hasPermission ? 'write' : 'read')}
                          style={{ padding: '2px 5px', fontSize: 10, backgroundColor: pUser.hasPermission ? '#ff9800' : '#4caf50' }}
                          title={pUser.hasPermission ? 'Make Read-Only' : 'Grant Write Access'}
                        >
                          {pUser.hasPermission ? 'Restrict' : 'Allow'}
                        </button>
                        
                        {/* Audio Mute toggle */}
                        <button 
                          onClick={() => handleAdminToggleMute(pUser.userId, pUser.isMuted)}
                          style={{ padding: '2px 5px', fontSize: 10, backgroundColor: '#333' }}
                          title={pUser.isMuted ? 'Force Unmute microphone' : 'Force Mute microphone'}
                        >
                          {pUser.isMuted ? <Mic size={10} style={{ color: '#ff5555' }} /> : <MicOff size={10} />}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Studio Body */}
      <div className="main-body">
        
        {/* 1. Activity Bar */}
        <div className="activity-bar">
          <div className="activity-bar-top">
            <div className={`activity-btn ${activeTab === 'explorer' ? 'active' : ''}`} onClick={() => setActiveTab('explorer')} title="Explorer">
              <Folder size={22} />
            </div>
            <div className={`activity-btn ${activeTab === 'comments' ? 'active' : ''}`} onClick={() => setActiveTab('comments')} title="Comments">
              <MessageSquare size={22} />
            </div>
            <div className={`activity-btn ${activeTab === 'git' ? 'active' : ''}`} onClick={() => setActiveTab('git')} title="Source Control (Git)">
              <GitBranch size={22} />
            </div>
            <div className={`activity-btn ${activeTab === 'extensions' ? 'active' : ''}`} onClick={() => setActiveTab('extensions')} title="Extensions Marketplace">
              <Sparkles size={22} />
            </div>
            {installedExtensions.includes('todo') && (
              <div className={`activity-btn ${activeTab === 'todo' ? 'active' : ''}`} onClick={() => setActiveTab('todo')} title="Todo Comments Scanner">
                <CheckSquare size={20} style={{ color: '#007acc' }} />
              </div>
            )}
            {installedExtensions.includes('paint') && (
              <div className={`activity-btn ${activeTab === 'paint' ? 'active' : ''}`} onClick={() => setActiveTab('paint')} title="Collaborative Paint Board">
                <Palette size={20} style={{ color: '#e91e63' }} />
              </div>
            )}
            {installedExtensions.includes('chat') && (
              <div className={`activity-btn ${activeTab === 'chat' ? 'active' : ''}`} onClick={() => setActiveTab('chat')} title="Project Chat Room">
                <MessageSquare size={20} style={{ color: '#ff9800' }} />
              </div>
            )}
            {installedExtensions.includes('calc') && (
              <div className={`activity-btn ${activeTab === 'calc' ? 'active' : ''}`} onClick={() => setActiveTab('calc')} title="Sandbox Console Calculator">
                <Calculator size={20} style={{ color: '#4caf50' }} />
              </div>
            )}
            <div className={`activity-btn ${activeTab === 'audio' ? 'active' : ''}`} onClick={() => setActiveTab('audio')} title="Discord Voice Chat">
              <Volume2 size={22} />
            </div>
          </div>
          <div className="activity-bar-bottom">
            <div className={`activity-btn ${activeTab === 'settings' ? 'active' : ''}`} onClick={() => setActiveTab('settings')} title="Settings (Themes)">
              <Settings size={22} />
            </div>
          </div>
        </div>

        {/* 2. Sidebar Drawer Panel */}
        <div className="sidebar-panel">
          {activeTab === 'explorer' && (
            <>
              <div className="sidebar-title">
                <span>Explorer: Workspace</span>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button 
                    onClick={() => {
                      setCreateType('file');
                      setCreateParentPath('');
                      setShowFileInput(!showFileInput);
                    }} 
                    style={{ padding: '2px 5px', fontSize: 10 }}
                    title="New File"
                  >
                    +📄
                  </button>
                  <button 
                    onClick={() => {
                      setCreateType('folder');
                      setCreateParentPath('');
                      setShowFileInput(!showFileInput);
                    }} 
                    style={{ padding: '2px 5px', fontSize: 10 }}
                    title="New Folder"
                  >
                    +📁
                  </button>
                </div>
              </div>
              <div className="sidebar-content">
                {showFileInput && (
                  <form onSubmit={handleCreateItem} style={{ padding: '0 15px 10px' }}>
                    <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 3 }}>
                      Create {createType} {createParentPath ? `inside "${createParentPath}"` : 'at root'}
                    </div>
                    <input 
                      type="text" 
                      value={createName} 
                      onChange={e => setCreateName(e.target.value)} 
                      placeholder={createType === 'file' ? 'e.g. index.js' : 'e.g. components'} 
                      required 
                      style={{ width: '100%', marginBottom: 5, fontSize: 12, padding: '4px 6px' }} 
                    />
                    <div style={{ display: 'flex', gap: 5 }}>
                      <button type="submit" style={{ flex: 1, padding: 3, fontSize: 10 }}>Create</button>
                      <button type="button" className="secondary" onClick={() => setShowFileInput(false)} style={{ flex: 1, padding: 3, fontSize: 10 }}>Cancel</button>
                    </div>
                  </form>
                )}
                <div style={{ padding: '5px 10px', display: 'flex', flexDirection: 'column', gap: 3 }}>
                  {renderFileTree(buildFileTree(files))}
                </div>
              </div>
            </>
          )}

          {activeTab === 'comments' && (
            <>
              <div className="sidebar-title">
                <span>Code Comments</span>
              </div>
              <div className="sidebar-content" style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
                <form onSubmit={handleAddComment} style={{ padding: '10px 15px', borderBottom: '1px solid var(--border-color)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <div style={{ flex: 1 }}>
                      <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>Line Number</label>
                      <input 
                        type="number" 
                        min={1} 
                        value={newCommentLine} 
                        onChange={e => setNewCommentLine(parseInt(e.target.value) || 1)} 
                        style={{ width: '100%', padding: '4px 6px' }}
                      />
                    </div>
                    <div style={{ flex: 2 }}>
                      <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>Target File</label>
                      <input 
                        type="text" 
                        readOnly 
                        value={activeFilePath ? activeFilePath.split('/').pop() : 'None'} 
                        style={{ width: '100%', padding: '4px 6px', background: 'var(--bg-hover)' }}
                      />
                    </div>
                  </div>
                  <div>
                    <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>Comment text</label>
                    <textarea
                      value={newCommentText}
                      onChange={e => setNewCommentText(e.target.value)}
                      placeholder="Add code review comment..."
                      rows={2}
                      required
                      style={{ width: '100%', fontSize: 12, resize: 'none' }}
                    />
                  </div>
                  <button type="submit" disabled={!activeFilePath || myPermission !== 'write'} style={{ fontSize: 11 }}>
                    Post Comment
                  </button>
                </form>

                <div style={{ flex: 1, overflowY: 'auto', padding: '15px 15px 10px', display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {comments.length === 0 ? (
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', textAlign: 'center', marginTop: 20 }}>
                      No review comments posted.
                    </div>
                  ) : (
                    comments.map(c => (
                      <div key={c.id} style={{ padding: 10, background: 'rgba(255,255,255,0.02)', border: '1px solid var(--border-color)', borderRadius: 4, display: 'flex', flexDirection: 'column', gap: 4 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11 }}>
                          <span style={{ fontWeight: 'bold', color: 'var(--accent-color)' }}>{c.author}</span>
                          <span style={{ color: 'var(--text-muted)' }}>{c.file_path.split('/').pop()}:L{c.line_number}</span>
                        </div>
                        <p style={{ fontSize: 12, color: 'var(--text-main)', wordBreak: 'break-word' }}>{c.comment_text}</p>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
                          <span style={{ fontSize: 9, color: 'var(--text-muted)' }}>{new Date(c.timestamp).toLocaleTimeString()}</span>
                          {(user.username === c.author || projectData.project.owner_id === user.id) && (
                            <button 
                              onClick={() => handleDeleteComment(c.id)}
                              style={{ padding: '1px 5px', fontSize: 9, backgroundColor: '#ff5555', border: 'none' }}
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </>
          )}

          {activeTab === 'git' && (
            <GitPanel 
              files={files} 
              commits={gitCommits}
              onCommit={handleCommitProject}
              onShowDiff={handleShowDiff}
              backendUrl={backendUrl}
              projectCode={projectCode}
              token={token}
            />
          )}

          {activeTab === 'extensions' && (
            <div style={{ display: 'flex', flexDirection: 'column', height: '100%', backgroundColor: '#1e1e1e', color: '#cccccc' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px 6px', borderBottom: '1px solid var(--border-color)' }}>
                <span style={{ fontSize: 12, textTransform: 'uppercase', fontWeight: 'bold', color: '#abb2bf', letterSpacing: 0.5 }}>Extensions</span>
                <div style={{ display: 'flex', gap: 10, color: '#858585' }}>
                  <span title="Clear Search" style={{ cursor: 'pointer' }} onClick={() => setExtensionSearch('')}>↻</span>
                  <span>•••</span>
                </div>
              </div>

              <div style={{ padding: '8px 14px' }}>
                <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                  <input
                    type="text"
                    value={extensionSearch}
                    onChange={e => setExtensionSearch(e.target.value)}
                    placeholder="Search Extensions in Marketplace"
                    style={{
                      width: '100%',
                      padding: '4px 26px 4px 8px',
                      fontSize: 12,
                      backgroundColor: '#252526',
                      border: '1px solid #3c3c3c',
                      color: '#d4d4d4',
                      outline: 'none',
                      borderRadius: 2
                    }}
                  />
                  <span style={{ position: 'absolute', right: 8, fontSize: 11, color: '#858585', pointerEvents: 'none' }}>🔍</span>
                </div>
              </div>

              <div style={{ padding: '0 14px 10px', fontSize: 10, color: '#858585', lineHeight: '14px', borderBottom: '1px solid #2d2d2d' }}>
                By default, Gravity Studios uses Open VSX as a marketplace. This can be changed in <span style={{ color: '#007acc', cursor: 'pointer' }}>Gravity Studios settings</span>.
              </div>

              <div style={{ flex: 1, overflowY: 'auto' }}>
                <div style={{ borderBottom: '1px solid #252526' }}>
                  <div 
                    onClick={() => setInstalledOpen(!installedOpen)}
                    style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 14px', backgroundColor: '#252526', cursor: 'pointer', userSelect: 'none' }}
                  >
                    <span style={{ fontSize: 11, fontWeight: 'bold', textTransform: 'uppercase', color: '#abb2bf', display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ width: 8, display: 'inline-block' }}>{installedOpen ? '▼' : '▶'}</span>
                      Installed
                    </span>
                    <span style={{ fontSize: 10, background: '#3a3d41', color: '#cccccc', padding: '1px 5px', borderRadius: 10 }}>
                      {filteredInstalled.length}
                    </span>
                  </div>

                  {installedOpen && (
                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                      {filteredInstalled.length === 0 ? (
                        <div style={{ padding: 10, fontSize: 11, color: '#858585', textAlign: 'center' }}>No extensions matching query.</div>
                      ) : (
                        filteredInstalled.map(ext => renderExtensionItem(ext, true))
                      )}
                    </div>
                  )}
                </div>

                <div>
                  <div 
                    onClick={() => setRecommendedOpen(!recommendedOpen)}
                    style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 14px', backgroundColor: '#252526', cursor: 'pointer', userSelect: 'none' }}
                  >
                    <span style={{ fontSize: 11, fontWeight: 'bold', textTransform: 'uppercase', color: '#abb2bf', display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ width: 8, display: 'inline-block' }}>{recommendedOpen ? '▼' : '▶'}</span>
                      Recommended
                    </span>
                    <span style={{ fontSize: 10, background: '#3a3d41', color: '#cccccc', padding: '1px 5px', borderRadius: 10 }}>
                      {filteredRecommended.length}
                    </span>
                  </div>

                  {recommendedOpen && (
                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                      {filteredRecommended.length === 0 ? (
                        <div style={{ padding: 10, fontSize: 11, color: '#858585', textAlign: 'center' }}>No recommendations.</div>
                      ) : (
                        filteredRecommended.map(ext => renderExtensionItem(ext, false))
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'todo' && (
            <ExtensionSandbox extensionId="todo" />
          )}

          {activeTab === 'calc' && (
            <ExtensionSandbox extensionId="calc" />
          )}

          {activeTab === 'chat' && (
            <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
              <div className="sidebar-title">
                <span>Team Chat Room</span>
              </div>
              <div className="sidebar-content" style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
                <div style={{ flex: 1, overflowY: 'auto', padding: 15, display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {chatMessages.length === 0 ? (
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', textAlign: 'center', marginTop: 30 }}>
                      No messages. Say hello to your collaborators!
                    </div>
                  ) : (
                    chatMessages.map((msg, idx) => (
                      <div key={idx} style={{ padding: '6px 10px', background: 'rgba(255,255,255,0.02)', borderRadius: 4, alignSelf: msg.sender === user.username ? 'flex-end' : 'flex-start', maxWidth: '85%' }}>
                        <div style={{ fontSize: 10, fontWeight: 'bold', color: msg.sender === user.username ? 'var(--accent-color)' : '#4caf50', marginBottom: 2 }}>
                          {msg.sender}
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--text-main)', wordBreak: 'break-all' }}>{msg.text}</div>
                      </div>
                    ))
                  )}
                </div>
                <form onSubmit={handleSendChatMessage} style={{ padding: 10, borderTop: '1px solid var(--border-color)', display: 'flex', gap: 6 }}>
                  <input 
                    type="text" 
                    value={chatInput} 
                    onChange={e => setChatInput(e.target.value)} 
                    placeholder="Send message..." 
                    style={{ flex: 1, fontSize: 12, padding: '4px 6px' }} 
                  />
                  <button type="submit" style={{ padding: '4px 10px', fontSize: 11 }}>Send</button>
                </form>
              </div>
            </div>
          )}

          {activeTab === 'audio' && (
            <AudioPanel
              user={user}
              projectCode={projectCode}
              socket={socketRef.current}
              presenceUsers={presenceUsers}
              myMicMuted={myMicMuted}
              onToggleMicMute={() => setMyMicMuted(!myMicMuted)}
            />
          )}

          {activeTab === 'settings' && (
            <>
              <div className="sidebar-title">
                <span>Color Themes</span>
              </div>
              <div className="sidebar-content" style={{ padding: '10px 15px', display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div>
                  <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 5 }}>Select Theme</label>
                  <select 
                    value={activeTheme} 
                    onChange={e => onChangeTheme(e.target.value)} 
                    style={{ width: '100%' }}
                  >
                    <option value="theme-dark-plus">VS Code Dark+</option>
                    <option value="theme-dracula">Dracula</option>
                    <option value="theme-monokai">Monokai</option>
                    <option value="theme-github-dark">GitHub Dark</option>
                    <option value="theme-one-dark">One Dark Pro</option>
                    <option value="theme-light-plus">VS Code Light+</option>
                  </select>
                </div>
                <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: 15, marginTop: 10 }}>
                  <button onClick={onOpenSettings} style={{ width: '100%' }}>
                    Configure Gemini API
                  </button>
                </div>
              </div>
            </>
          )}
        </div>

        {/* 3. Editor & Tabs Panel (Center) */}
        <div className="editor-container" style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
            {gitDiffFile ? (
              <div className="diff-container">
                <div className="diff-header">
                  <span>Comparing Changes: <strong>{gitDiffFile}</strong> (Left: Original Commit | Right: Workspace Live)</span>
                  <button onClick={() => setGitDiffFile(null)} style={{ padding: '2px 8px', fontSize: 11 }}>Close Diff</button>
                </div>
                <div style={{ flex: 1 }}>
                  <EditorArea 
                    isDiffView={true}
                    originalContent={gitDiffOriginalContent}
                    modifiedContent={gitDiffModifiedContent}
                    filePath={gitDiffFile}
                    activeTheme={activeTheme}
                  />
                </div>
              </div>
            ) : activeTab === 'paint' ? (
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', height: '100%', backgroundColor: '#1e1e1e' }}>
                <div style={{ padding: '8px 15px', borderBottom: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', backgroundColor: 'var(--titlebar-bg)' }}>
                  <span style={{ fontSize: 13, fontWeight: 'bold' }}>🎨 Collaborative Paint Whiteboard</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Brush:</span>
                    <input type="color" value={brushColor} onChange={e => setBrushColor(e.target.value)} style={{ width: 30, height: 20, border: 'none', cursor: 'pointer', background: 'transparent' }} />
                    <button onClick={clearCanvas} style={{ padding: '2px 8px', fontSize: 10, backgroundColor: '#ff5555', border: 'none' }}>Clear Canvas</button>
                  </div>
                </div>
                <div style={{ flex: 1, position: 'relative' }}>
                  <canvas
                    ref={canvasRef}
                    onMouseDown={startDrawing}
                    onMouseMove={drawLocal}
                    onMouseUp={stopDrawing}
                    onMouseLeave={stopDrawing}
                    style={{ width: '100%', height: '100%', display: 'block', cursor: 'crosshair', background: '#252526' }}
                  />
                </div>
              </div>
            ) : activeFilePath ? (
              <>
                {/* File Tabs */}
                <div className="editor-tabs">
                  {openTabs.map(tPath => (
                    <div 
                      key={tPath} 
                      className={`editor-tab ${activeFilePath === tPath ? 'active' : ''}`}
                      onClick={() => handleTabOpen(tPath)}
                    >
                      <span>{tPath.split('/').pop()}</span>
                      <span className="tab-close" onClick={(e) => handleTabClose(tPath, e)}>×</span>
                    </div>
                  ))}
                </div>
                {/* Monaco Live Workspace Editor */}
                <div style={{ flex: 1, position: 'relative' }}>
                  <EditorArea
                    isDiffView={false}
                    filePath={activeFilePath}
                    content={files.find(f => f.path === activeFilePath)?.content || ''}
                    onChange={(newVal) => handleLocalCodeChange(activeFilePath, newVal)}
                    permission={myPermission}
                    activeTheme={activeTheme}
                    socket={socketRef.current}
                    roomCode={projectCode}
                    remoteCursors={remoteCursors}
                    spellCheckEnabled={spellCheckEnabled}
                    errorLensEnabled={errorLensEnabled}
                    comments={comments}
                    onValidationErrors={setValidationErrors}
                  />
                </div>
              </>
            ) : (
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', color: 'var(--text-muted)' }}>
                <Code size={48} style={{ marginBottom: 15, strokeWidth: 1 }} />
                <h3 style={{ fontSize: 15, fontWeight: 500, marginBottom: 5 }}>No Open File Tabs</h3>
                <p style={{ fontSize: 12 }}>Select a file from the explorer sidebar or create a new one.</p>
              </div>
            )}
          </div>

          {/* Bottom Panel drawer tabs: Terminal, Problems, Output */}
          {showBottomPanel && (
            <div style={{
              height: 240,
              backgroundColor: '#181818',
              borderTop: '1px solid var(--border-color)',
              display: 'flex',
              flexDirection: 'column',
              color: '#cccccc',
              minHeight: 0
            }}>
              {/* Header Tabs */}
              <div style={{ 
                display: 'flex', 
                alignItems: 'center', 
                justifyContent: 'space-between', 
                padding: '0 15px', 
                height: 32, 
                backgroundColor: 'var(--titlebar-bg)', 
                borderBottom: '1px solid var(--border-color)',
                fontSize: 11,
                textTransform: 'uppercase',
                fontWeight: 'bold',
                letterSpacing: 0.5
              }}>
                <div style={{ display: 'flex', gap: 20 }}>
                  <span 
                    onClick={() => setActivePanelTab('terminal')}
                    style={{ 
                      cursor: 'pointer', 
                      color: activePanelTab === 'terminal' ? 'var(--accent-color)' : 'var(--text-muted)',
                      borderBottom: activePanelTab === 'terminal' ? '1.5px solid var(--accent-color)' : 'none',
                      padding: '8px 0'
                    }}
                  >
                    Terminal
                  </span>
                  <span 
                    onClick={() => setActivePanelTab('problems')}
                    style={{ 
                      cursor: 'pointer', 
                      color: activePanelTab === 'problems' ? 'var(--accent-color)' : 'var(--text-muted)',
                      borderBottom: activePanelTab === 'problems' ? '1.5px solid var(--accent-color)' : 'none',
                      padding: '8px 0',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 4
                    }}
                  >
                    Problems
                    {validationErrors.length > 0 && (
                      <span style={{ fontSize: 9, backgroundColor: '#ff5555', color: 'white', borderRadius: '50%', padding: '1px 5px' }}>
                        {validationErrors.length}
                      </span>
                    )}
                  </span>
                  <span 
                    onClick={() => setActivePanelTab('output')}
                    style={{ 
                      cursor: 'pointer', 
                      color: activePanelTab === 'output' ? 'var(--accent-color)' : 'var(--text-muted)',
                      borderBottom: activePanelTab === 'output' ? '1.5px solid var(--accent-color)' : 'none',
                      padding: '8px 0'
                    }}
                  >
                    Output
                  </span>
                </div>
                
                <div style={{ display: 'flex', gap: 10, color: 'var(--text-muted)' }}>
                  <span onClick={() => setShowBottomPanel(false)} title="Close Panel" style={{ cursor: 'pointer', padding: '2px 5px', fontSize: 13 }}>×</span>
                </div>
              </div>

              {/* Content body */}
              <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
                {activePanelTab === 'terminal' && (
                  <div style={{
                    flex: 1,
                    overflowY: 'auto',
                    padding: '8px 12px',
                    fontFamily: 'var(--code-font), monospace',
                    fontSize: 12,
                    lineHeight: '18px',
                    color: '#d4d4d4',
                    backgroundColor: '#181818',
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-all'
                  }}>
                    {terminalHistory.join('')}
                    
                    <div style={{ display: 'flex', alignItems: 'center', gap: 4, width: '100%', marginTop: 2 }}>
                      <span style={{ color: '#4caf50', whiteSpace: 'nowrap' }}>{currentPrompt}&gt;</span>
                      <form onSubmit={handleTerminalSubmit} style={{ flex: 1, display: 'flex' }}>
                        <input
                          type="text"
                          value={terminalInput}
                          onChange={e => setTerminalInput(e.target.value)}
                          onKeyDown={handleTerminalKeyDown}
                          disabled={myPermission === 'read'}
                          style={{
                            flex: 1,
                            backgroundColor: 'transparent',
                            border: 'none',
                            outline: 'none',
                            color: '#ffffff',
                            fontFamily: 'var(--code-font), monospace',
                            fontSize: 12,
                            padding: 0,
                            caretColor: '#007acc'
                          }}
                          placeholder={myPermission === 'read' ? 'Read-only Terminal' : ''}
                        />
                      </form>
                    </div>
                    <div ref={terminalBottomRef} />
                  </div>
                )}

                {activePanelTab === 'problems' && (
                  <div style={{ flex: 1, overflowY: 'auto', padding: '10px 15px', display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12 }}>
                    {validationErrors.length === 0 ? (
                      <div style={{ color: 'var(--text-muted)', textAlign: 'center', marginTop: 15 }}>No problems have been detected in the workspace files.</div>
                    ) : (
                      validationErrors.map((err, idx) => (
                        <div key={idx} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, color: err.severity === 'error' ? '#ff5555' : '#ffb86c' }}>
                          <span style={{ fontWeight: 'bold' }}>[{err.severity.toUpperCase()}]</span>
                          <span>Line {err.line}, Column {err.column}: {err.message}</span>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {activePanelTab === 'output' && (
                  <div style={{ flex: 1, overflowY: 'auto', padding: '10px 15px', fontFamily: 'var(--code-font), monospace', fontSize: 12, color: '#858585', whiteSpace: 'pre-wrap' }}>
                    {outputLogs.map((log, idx) => (
                      <div key={idx} style={{ marginBottom: 4 }}>{log}</div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* 4. Gemini AI Code Assist Panel (Right Sidebar) */}
        <GeminiPanel 
          files={files} 
          activeFilePath={activeFilePath}
          token={token}
          backendUrl={backendUrl}
          onInjectCode={(injectedCode) => {
            if (activeFilePath && myPermission === 'write') {
              handleLocalCodeChange(activeFilePath, injectedCode);
            }
          }}
          onCreateFileAndInject={(filePath, content) => {
            if (myPermission !== 'write') return;
            
            // 1. Send file-create event to server
            socketRef.current.emit('file-create', { 
              roomCode: projectCode, 
              projectId: projectData.project.id, 
              path: filePath 
            });

            // 2. Update local state
            setFiles(prev => {
              if (prev.some(f => f.path === filePath)) {
                return prev.map(f => f.path === filePath ? { ...f, content } : f);
              }
              return [...prev, { path: filePath, content }];
            });

            // 3. Open the file in editor tab and set active
            setOpenTabs(prev => Array.from(new Set([...prev, filePath])));
            setActiveFilePath(filePath);

            // 4. Send code-change event to sync code content to disk/database
            socketRef.current.emit('code-change', {
              roomCode: projectCode,
              projectId: projectData.project.id,
              path: filePath,
              content: content
            });
          }}
        />

      </div>

      {/* Floating profile cards box in the right corner */}
      <div style={{ position: 'absolute', right: 320, bottom: 40, zIndex: 100, display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 10 }}>
        <div 
          onClick={() => setShowRightProfileOverlay(!showRightProfileOverlay)}
          style={{ display: 'flex', gap: 8, background: 'var(--bg-sidebar)', padding: '6px 14px', borderRadius: 20, border: '1px solid var(--border-color)', boxShadow: '0 4px 12px rgba(0,0,0,0.4)', alignItems: 'center', cursor: 'pointer' }}
        >
          <div style={{ width: 8, height: 8, borderRadius: '50%', backgroundColor: '#4caf50' }}></div>
          <span style={{ fontSize: 11, fontWeight: 'bold', color: 'var(--text-main)' }}>Collaborators ({presenceUsers.length})</span>
          <div style={{ display: 'flex', marginLeft: 4 }}>
            {presenceUsers.slice(0, 3).map((pUser, idx) => (
              <div 
                key={pUser.socketId} 
                style={{ 
                  width: 22, 
                  height: 22, 
                  borderRadius: '50%', 
                  backgroundColor: getRandomColorForUser(pUser.socketId), 
                  color: 'white', 
                  fontSize: 10, 
                  fontWeight: 'bold', 
                  display: 'flex', 
                  alignItems: 'center', 
                  justifyContent: 'center', 
                  border: '2px solid var(--bg-sidebar)',
                  marginLeft: idx > 0 ? -6 : 0
                }}
                title={pUser.username}
              >
                {pUser.username.substring(0, 1).toUpperCase()}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Status Bar */}
      <div className="status-bar">
        <div className="status-section">
          <div className="status-item" style={{ backgroundColor: '#007acc' }}>
            <Radio size={12} />
            <span>{wsConnected ? 'Connected Live' : 'Offline Mode'}</span>
          </div>
          <div className="status-item">
            <GitBranch size={12} />
            <span>main</span>
          </div>
          <div className="status-item" onClick={() => setShowBottomPanel(!showBottomPanel)} style={{ color: showBottomPanel ? '#4caf50' : 'white', cursor: 'pointer' }}>
            <Terminal size={12} />
            <span>Terminal</span>
          </div>
        </div>
        <div className="status-section">
          <div className="status-item">
            <span>Spaces: 2</span>
          </div>
          <div className="status-item">
            <span>UTF-8</span>
          </div>
          <div className="status-item">
            <span>JavaScript React</span>
          </div>
        </div>
      </div>
    </div>
  );
}

const getRandomColorForUser = (socketId) => {
  let hash = 0;
  for (let i = 0; i < (socketId || '').length; i++) {
    hash = socketId.charCodeAt(i) + ((hash << 5) - hash);
  }
  const colors = ['#f44336', '#4caf50', '#2196f3', '#ff9800', '#9c27b0', '#e91e63', '#00abc0'];
  return colors[Math.abs(hash) % colors.length];
};

const ALL_EXTENSIONS = [
  {
    id: 'clangd',
    name: 'clangd',
    description: 'C/C++ completion, navigation, and code formatting using clangd',
    publisher: 'llvm-vs-code-extensions',
    type: 'installed-fixed',
    color: '#00bcd4',
    iconLetter: 'C'
  },
  {
    id: 'go',
    name: 'Go',
    description: 'Rich Go language support for Visual Studio Code',
    publisher: 'golang',
    type: 'installed-fixed',
    color: '#00a8e8',
    iconLetter: 'G'
  },
  {
    id: 'python',
    name: 'Python',
    description: 'Python language support with extension autocomplete, linting',
    publisher: 'ms-python',
    type: 'installed-fixed',
    color: '#ffd43b',
    iconLetter: 'P'
  },
  {
    id: 'spellcheck',
    name: 'Spell Checker',
    description: 'Highlights spelling typos inside code files with red wavy lines',
    publisher: 'cllab-code',
    type: 'toggleable',
    color: '#6272a4',
    iconLetter: 'S'
  },
  {
    id: 'errorlens',
    name: 'Error Lens',
    description: 'Displays compiler syntax errors and warnings inline at line ends',
    publisher: 'cllab-code',
    type: 'toggleable',
    color: '#ff5555',
    iconLetter: 'E'
  },
  {
    id: 'todo',
    name: 'Todo Comments Scan',
    description: 'Integrates a TODO checker scanner inside the sidebar activity tabs',
    publisher: 'sandbox-ext',
    type: 'installable',
    color: '#007acc',
    iconLetter: 'T'
  },
  {
    id: 'paint',
    name: 'Collaborative Whiteboard',
    description: 'Enables a collaborative drawing sketch canvas for visual project design',
    publisher: 'cllab-code',
    type: 'installable',
    installs: '5.7M',
    rating: 5,
    color: '#e91e63',
    iconLetter: 'W'
  },
  {
    id: 'chat',
    name: 'Team Live Chat',
    description: 'Enables a live group chat conversation sidebar for remote collaborators',
    publisher: 'cllab-code',
    type: 'installable',
    installs: '220K',
    rating: 4,
    color: '#ff9800',
    iconLetter: 'L'
  },
  {
    id: 'calc',
    name: 'Sandbox Calculator',
    description: 'Loads a sandboxed calculator and CPU test framework inside isolated frames',
    publisher: 'sandbox-ext',
    type: 'installable',
    installs: '120K',
    rating: 4,
    color: '#4caf50',
    iconLetter: 'X'
  },
  {
    id: 'docker',
    name: 'Docker',
    description: 'Makes it easy to create, manage, and debug containerized applications',
    publisher: 'ms-azuretools',
    type: 'installable-general',
    installs: '9.2M',
    rating: 5,
    color: '#2496ed',
    iconLetter: 'D'
  },
  {
    id: 'firefox',
    name: 'Debugger for Firefox',
    description: 'Debug your web application or browser extensions in Firefox',
    publisher: 'firefox-devtools',
    type: 'installable-general',
    installs: '340K',
    rating: 4,
    color: '#ff7b12',
    iconLetter: 'F'
  },
  {
    id: 'edge',
    name: 'Microsoft Edge Tools for VS Code',
    description: 'Use the Microsoft Edge Tools from inside the editor',
    publisher: 'ms-edgedevtools',
    type: 'installable-general',
    installs: '224K',
    rating: 4,
    color: '#0078d4',
    iconLetter: 'M'
  }
];
