import React, { useState, useEffect } from 'react';
import { Play, Sparkles, Folder, Radio, Lock, LogOut, Code, Key } from 'lucide-react';
import confetti from 'canvas-confetti';
import Workspace from './components/Workspace.jsx';

const BACKEND_URL = 'http://localhost:5000';
const API_URL = `${BACKEND_URL}/api`;

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }
  componentDidCatch(error, errorInfo) {
    console.error("ErrorBoundary caught an error:", error, errorInfo);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: 40, color: '#f48771', backgroundColor: '#1e1e1e', height: '100vh', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', textAlign: 'center', gap: 15 }}>
          <h2 style={{ fontSize: 20, fontWeight: 700 }}>Workspace Interface Crashed</h2>
          <p style={{ fontSize: 13, color: '#858585', maxWidth: 600 }}>
            An unexpected error occurred during rendering the VS Code Workspace:
          </p>
          <pre style={{ padding: 15, background: '#252526', border: '1px solid #333', borderRadius: 4, fontFamily: 'monospace', fontSize: 12, color: '#f48771', maxWidth: '100%', overflowX: 'auto', textAlign: 'left' }}>
            {this.state.error?.stack || this.state.error?.toString()}
          </pre>
          <button onClick={() => window.location.reload()} style={{ padding: '8px 16px', fontSize: 12 }}>
            Reload Workspace
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const [token, setToken] = useState(localStorage.getItem('token') || '');
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(!!token);

  // Splash Screen States
  const [showSplash, setShowSplash] = useState(true);
  const [splashFade, setSplashFade] = useState(false);
  const [splashText, setSplashText] = useState('BOOTING CORE ENVIRONMENT...');

  useEffect(() => {
    const t1 = setTimeout(() => setSplashText('ESTABLISHING SECURE PROTOCOLS...'), 700);
    const t2 = setTimeout(() => setSplashText('SYNAPSE CONNECTIONS LINKED...'), 1400);
    const t3 = setTimeout(() => setSplashText('GRAVITY ONLINE.'), 2000);
    
    const tFade = setTimeout(() => {
      setSplashFade(true);
      const tRemove = setTimeout(() => {
        setShowSplash(false);
      }, 800);
    }, 2500);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      clearTimeout(tFade);
    };
  }, []);
  
  // Dashboard states
  const [myProjects, setMyProjects] = useState([]);
  const [newProjectName, setNewProjectName] = useState('');
  const [joinRoomCode, setJoinRoomCode] = useState('');
  const [activeProjectCode, setActiveProjectCode] = useState('');
  const [activeProjectData, setActiveProjectData] = useState(null);
  const [dashboardError, setDashboardError] = useState('');
  const [isCreatingProject, setIsCreatingProject] = useState(false);
  const [isJoiningProject, setIsJoiningProject] = useState(false);

  // Auth form states
  const [authTab, setAuthTab] = useState('login'); // 'login' | 'signup'
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');

  // Global settings
  const [activeTheme, setActiveTheme] = useState(localStorage.getItem('vscode_theme') || 'theme-dark-plus');
  const [geminiKey, setGeminiKey] = useState(localStorage.getItem('gemini_api_key') || '');
  const [showSettingsModal, setShowSettingsModal] = useState(false);

  // Fetch current user on mount
  useEffect(() => {
    if (token) {
      fetch(`${API_URL}/auth/me`, {
        headers: { Authorization: `Bearer ${token}` }
      })
        .then(res => {
          if (!res.ok) throw new Error('Token expired');
          return res.json();
        })
        .then(data => {
          setUser(data.user);
          fetchProjects(token);
        })
        .catch(() => {
          handleLogout();
        })
        .finally(() => setLoading(false));
    }
  }, [token]);

  // Apply theme to body element
  useEffect(() => {
    const bodyClass = document.body.className;
    // Clear theme classes
    document.body.className = '';
    document.body.classList.add(activeTheme);
    localStorage.setItem('vscode_theme', activeTheme);
  }, [activeTheme]);

  const fetchProjects = (authToken) => {
    fetch(`${API_URL}/projects/my-projects`, {
      headers: { Authorization: `Bearer ${authToken || token}` }
    })
      .then(res => res.json())
      .then(data => setMyProjects(data.projects || []))
      .catch(err => console.error('Error fetching projects:', err));
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    setToken('');
    setUser(null);
    setActiveProjectCode('');
    setActiveProjectData(null);
  };

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setAuthError('');
    const endpoint = authTab === 'login' ? 'login' : 'signup';
    const payload = authTab === 'login' ? { email, password } : { username, email, password };

    try {
      const res = await fetch(`${API_URL}/auth/${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Authentication failed');

      localStorage.setItem('token', data.token);
      setToken(data.token);
      setUser(data.user);
      fetchProjects(data.token);
      confetti({ particleCount: 80, spread: 60, origin: { y: 0.8 } });
    } catch (err) {
      setAuthError(err.message);
    }
  };

  const handleDownloadProject = async (code, name) => {
    try {
      const res = await fetch(`${API_URL}/projects/${code}/download`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) throw new Error('Download request failed');
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `${name.replace(/[^a-zA-Z0-9-_]/g, '_')}.zip`);
      document.body.appendChild(link);
      link.click();
      link.parentNode.removeChild(link);
    } catch (err) {
      alert('Failed to download project: ' + err.message);
    }
  };

  const handleDeleteProject = async (code) => {
    if (!window.confirm('Are you sure you want to permanently delete this project? This will erase all project files, commits, and comments. This action is irreversible.')) return;
    try {
      const res = await fetch(`${API_URL}/projects/${code}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        fetchProjects();
      } else {
        const data = await res.json();
        alert(data.error || 'Failed to delete project');
      }
    } catch (err) {
      console.error('Delete project error:', err);
    }
  };

  const handleCreateProject = async (e) => {
    e.preventDefault();
    if (!newProjectName.trim()) return;
    setDashboardError('');
    setIsCreatingProject(true);

    try {
      const res = await fetch(`${API_URL}/projects/create`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ name: newProjectName })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to create project');

      setNewProjectName('');
      fetchProjects();
      handleLoadProject(data.code);
    } catch (err) {
      setDashboardError(err.message);
    } finally {
      setIsCreatingProject(false);
    }
  };

  const handleJoinProject = async (e) => {
    e.preventDefault();
    if (!joinRoomCode.trim()) return;
    setDashboardError('');
    setIsJoiningProject(true);

    try {
      await handleLoadProject(joinRoomCode);
    } catch (err) {
      setDashboardError(err.message);
    } finally {
      setIsJoiningProject(false);
    }
  };

  const handleLoadProject = async (code) => {
    setDashboardError('');
    try {
      const res = await fetch(`${API_URL}/projects/${code}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Project not found');

      setActiveProjectData(data);
      setActiveProjectCode(code);
      setJoinRoomCode('');
      confetti({ particleCount: 100, spread: 70, origin: { y: 0.8 } });
    } catch (err) {
      setDashboardError(err.message);
      throw err;
    }
  };

  const saveGeminiKey = (key) => {
    setGeminiKey(key);
    localStorage.setItem('gemini_api_key', key);
    setShowSettingsModal(false);
  };

  const renderActiveScreen = () => {
    if (loading) {
      return (
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh', backgroundColor: '#1e1e1e', color: '#858585' }}>
          <div style={{ textAlign: 'center' }}>
            <Sparkles size={40} style={{ animation: 'spin 2s linear infinite', color: '#007acc', marginBottom: 15 }} />
            <div>Initializing VS Code Workspace...</div>
          </div>
        </div>
      );
    }

    // Auth Screen
    if (!token || !user) {
      return (
        <div className="auth-container">
          <div className="auth-card">
            <div className="auth-header">
              <div className={`auth-tab ${authTab === 'login' ? 'active' : ''}`} onClick={() => setAuthTab('login')}>
                Sign In
              </div>
              <div className={`auth-tab ${authTab === 'signup' ? 'active' : ''}`} onClick={() => setAuthTab('signup')}>
                Sign Up
              </div>
            </div>
            <div className="auth-body">
              <div className="auth-brand">
                <Code size={28} style={{ color: '#007acc' }} />
                <span>Gravity Studios</span>
              </div>
              {authError && <div className="auth-error">{authError}</div>}
              <form onSubmit={handleAuthSubmit}>
                {authTab === 'signup' && (
                  <div className="auth-field">
                    <label>Username</label>
                    <input type="text" value={username} onChange={e => setUsername(e.target.value)} required placeholder="e.g. coder_friend" />
                  </div>
                )}
                <div className="auth-field">
                  <label>Email Address</label>
                  <input type="email" value={email} onChange={e => setEmail(e.target.value)} required placeholder="e.g. code@studio.com" />
                </div>
                <div className="auth-field">
                  <label>Password</label>
                  <input type="password" value={password} onChange={e => setPassword(e.target.value)} required placeholder="••••••••" />
                </div>
                <button type="submit" className="auth-button">
                  {authTab === 'login' ? 'Access Workspace' : 'Create Account'}
                </button>
              </form>
            </div>
          </div>
        </div>
      );
    }

    // Workspace Screen (Active Project)
    if (activeProjectCode && activeProjectData) {
      return (
        <div className={activeTheme} style={{ height: '100vh', display: 'flex', flexDirection: 'column' }}>
          <ErrorBoundary>
            <Workspace
              user={user}
              token={token}
              backendUrl={BACKEND_URL}
              projectData={activeProjectData}
              projectCode={activeProjectCode}
              onLeave={() => {
                setActiveProjectCode('');
                setActiveProjectData(null);
                fetchProjects();
              }}
              activeTheme={activeTheme}
              onChangeTheme={setActiveTheme}
              geminiKey={geminiKey}
              onOpenSettings={() => setShowSettingsModal(true)}
            />
          </ErrorBoundary>
          {showSettingsModal && (
            <SettingsModal
              currentKey={geminiKey}
              onSave={saveGeminiKey}
              onClose={() => setShowSettingsModal(false)}
            />
          )}
        </div>
      );
    }

    // Dashboard / Project Selection Screen
    return (
      <div className="dashboard-container">
        <div className="dashboard-header">
          <div>
            <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 5 }}>Welcome, {user.username}!</h1>
            <p style={{ color: '#858585', fontSize: 13 }}>Choose a project workspace or create a collaborative session.</p>
          </div>
          <div style={{ display: 'flex', gap: 15, alignItems: 'center' }}>
            <button className="secondary" onClick={() => setShowSettingsModal(true)} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Key size={14} /> Gemini Key
            </button>
            <button onClick={handleLogout} className="secondary" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <LogOut size={14} /> Log Out
            </button>
          </div>
        </div>

        {dashboardError && <div className="auth-error" style={{ marginBottom: 25 }}>{dashboardError}</div>}

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.2fr', gap: 40, alignItems: 'start' }}>
          
          {/* Left Side: Create / Join Forms */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 30 }}>
            {/* Create Project Card */}
            <div style={{ backgroundColor: '#252526', border: '1px solid #333333', borderRadius: 6, padding: 25 }}>
              <h2 style={{ fontSize: 16, marginBottom: 15, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Folder size={18} style={{ color: '#007acc' }} /> Create New Project
              </h2>
              <form onSubmit={handleCreateProject}>
                <div className="auth-field" style={{ marginBottom: 15 }}>
                  <label>Project Workspace Name</label>
                  <input type="text" value={newProjectName} onChange={e => setNewProjectName(e.target.value)} required placeholder="e.g. My Website App" />
                </div>
                <button type="submit" disabled={isCreatingProject} style={{ width: '100%' }}>
                  {isCreatingProject ? 'Creating...' : 'Initialize Workspace'}
                </button>
              </form>
            </div>

            {/* Join Project Card */}
            <div style={{ backgroundColor: '#252526', border: '1px solid #333333', borderRadius: 6, padding: 25 }}>
              <h2 style={{ fontSize: 16, marginBottom: 15, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Radio size={18} style={{ color: '#4caf50' }} /> Join Collaboration Room
              </h2>
              <form onSubmit={handleJoinProject}>
                <div className="auth-field" style={{ marginBottom: 15 }}>
                  <label>Enter 6-Digit Inviting Code</label>
                  <input type="text" maxLength={6} value={joinRoomCode} onChange={e => setJoinRoomCode(e.target.value.replace(/\D/g,''))} required placeholder="e.g. 847291" style={{ textAlign: 'center', letterSpacing: 5, fontSize: 18 }} />
                </div>
                <button type="submit" disabled={isJoiningProject} style={{ width: '100%', backgroundColor: '#4caf50' }}>
                  {isJoiningProject ? 'Connecting...' : 'Connect to Live Share'}
                </button>
              </form>
            </div>
          </div>

          {/* Right Side: Active Workspace Sessions List */}
          <div>
            <h2 style={{ fontSize: 18, marginBottom: 20, fontWeight: 600 }}>Active Projects</h2>
            {myProjects.length === 0 ? (
              <div style={{ border: '2px dashed #333333', borderRadius: 6, padding: '40px 20px', textAlign: 'center', color: '#858585' }}>
                <Code size={36} style={{ margin: '0 auto 15px', display: 'block', color: '#333333' }} />
                <div>No projects created yet. Form or join a workspace to start.</div>
              </div>
            ) : (
              <div className="dashboard-grid">
                {myProjects.map(proj => (
                  <div key={proj.id} className="project-card" onClick={() => handleLoadProject(proj.code)}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                      <h3 style={{ fontWeight: 600 }}>{proj.name}</h3>
                      {proj.owner_id === user.id ? (
                        <span style={{ fontSize: 10, backgroundColor: 'rgba(0,122,204,0.2)', color: '#007acc', padding: '2px 6px', borderRadius: 2 }}>Owner</span>
                      ) : (
                        <span style={{ fontSize: 10, backgroundColor: 'rgba(76,175,80,0.2)', color: '#4caf50', padding: '2px 6px', borderRadius: 2 }}>Guest</span>
                      )}
                    </div>
                    <p>Invite friends with the room code.</p>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div className="project-code-badge">{proj.code}</div>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button 
                          onClick={(e) => { e.stopPropagation(); handleDownloadProject(proj.code, proj.name); }}
                          style={{ padding: '2px 8px', fontSize: 10, backgroundColor: '#007acc', border: 'none', display: 'flex', alignItems: 'center', gap: 3 }}
                          title="Download Project ZIP"
                        >
                          Download
                        </button>
                        {proj.owner_id === user.id && (
                          <button 
                            onClick={(e) => { e.stopPropagation(); handleDeleteProject(proj.code); }}
                            style={{ padding: '2px 8px', fontSize: 10, backgroundColor: '#ff5555', border: 'none' }}
                            title="Delete Project Workspace"
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
        {showSettingsModal && (
          <SettingsModal
            currentKey={geminiKey}
            onSave={saveGeminiKey}
            onClose={() => setShowSettingsModal(false)}
          />
        )}
      </div>
    );
  };

  return (
    <>
      {renderActiveScreen()}
      {showSplash && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: '100vw',
          height: '100vh',
          backgroundColor: '#0a0a0c',
          zIndex: 10000,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#ffffff',
          overflow: 'hidden',
          fontFamily: 'Inter, sans-serif',
          opacity: splashFade ? 0 : 1,
          transform: splashFade ? 'scale(1.05)' : 'scale(1)',
          transition: 'all 0.8s cubic-bezier(0.16, 1, 0.3, 1)',
          pointerEvents: splashFade ? 'none' : 'auto'
        }}>
          {/* Animated Gravity Vortex */}
          <div style={{
            position: 'relative',
            width: 140,
            height: 140,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: 20
          }}>
            {/* Outermost Ripple Ring */}
            <div style={{
              position: 'absolute',
              width: '100%',
              height: '100%',
              borderRadius: '50%',
              border: '1px solid rgba(0, 122, 204, 0.15)',
              boxShadow: '0 0 40px rgba(0, 122, 204, 0.05)',
              animation: 'vortex-spin 8s linear infinite'
            }} />
            {/* Middle Glow Ring */}
            <div style={{
              position: 'absolute',
              width: '75%',
              height: '75%',
              borderRadius: '50%',
              border: '2px dashed rgba(0, 122, 204, 0.3)',
              boxShadow: '0 0 25px rgba(0, 122, 204, 0.1)',
              animation: 'vortex-spin-reverse 6s linear infinite'
            }} />
            {/* Inner Core */}
            <div style={{
              position: 'absolute',
              width: '45%',
              height: '45%',
              borderRadius: '50%',
              backgroundColor: '#007acc',
              background: 'radial-gradient(circle, #0098ff 0%, #0052a3 100%)',
              boxShadow: '0 0 35px #007acc, inset 0 0 15px rgba(255,255,255,0.6)',
              animation: 'core-pulse 2s infinite ease-in-out',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <Code size={24} style={{ color: 'white', animation: 'logo-float 2.5s infinite ease-in-out' }} />
            </div>
          </div>

          {/* Sci-fi Title Branding */}
          <div style={{ textAlign: 'center', zIndex: 10 }}>
            <h1 style={{
              fontSize: 32,
              fontWeight: 800,
              letterSpacing: 8,
              margin: '0 0 8px 0',
              textTransform: 'uppercase',
              background: 'linear-gradient(180deg, #ffffff 0%, #a2a2a6 100%)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              textShadow: '0 10px 30px rgba(0,122,204,0.15)',
              animation: 'text-track 3s cubic-bezier(0.16, 1, 0.3, 1) forwards'
            }}>
              Gravity
            </h1>
            <h2 style={{
              fontSize: 11,
              fontWeight: 600,
              letterSpacing: 6,
              color: '#858585',
              textTransform: 'uppercase',
              margin: 0
            }}>
              Studios
            </h2>
          </div>

          {/* Console Text Status */}
          <div style={{
            marginTop: 40,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 8
          }}>
            <span style={{
              fontSize: 9,
              fontFamily: 'Fira Code, monospace',
              color: '#007acc',
              letterSpacing: 1.5,
              textTransform: 'uppercase'
            }}>
              {splashText}
            </span>
            <div style={{ display: 'flex', gap: 4 }}>
              <span className="dot-pulse" style={{ width: 4, height: 4, borderRadius: '50%', backgroundColor: '#007acc', animation: 'dot-blink 1.4s infinite both' }} />
              <span className="dot-pulse" style={{ width: 4, height: 4, borderRadius: '50%', backgroundColor: '#007acc', animation: 'dot-blink 1.4s infinite both 0.2s' }} />
              <span className="dot-pulse" style={{ width: 4, height: 4, borderRadius: '50%', backgroundColor: '#007acc', animation: 'dot-blink 1.4s infinite both 0.4s' }} />
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function SettingsModal({ currentKey, onSave, onClose }) {
  const [key, setKey] = useState(currentKey);

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave(key);
  };

  return (
    <div className="modal-overlay">
      <div className="modal-content">
        <div className="modal-header">
          <span>Gemini AI configuration</span>
          <button onClick={onClose} className="secondary" style={{ padding: '2px 8px' }}>X</button>
        </div>
        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            <p style={{ fontSize: 13, color: '#858585' }}>
              To enable Gemini Code Assist and inline Vibe Coding, provide your Gemini API key. Keys are saved in your local web storage and are not shared.
            </p>
            <div className="auth-field">
              <label>Gemini API Key</label>
              <input type="password" value={key} onChange={e => setKey(e.target.value)} placeholder="AIzaSy..." required style={{ width: '100%' }} />
            </div>
          </div>
          <div className="modal-footer">
            <button type="button" onClick={onClose} className="secondary">Cancel</button>
            <button type="submit">Save Settings</button>
          </div>
        </form>
      </div>
    </div>
  );
}
