import React, { useState, useEffect } from 'react';
import { GitBranch, Clock, CornerDownRight, CheckSquare, GitCommit, FileDiff } from 'lucide-react';

export default function GitPanel({
  files,
  commits,
  onCommit,
  onShowDiff,
  backendUrl,
  projectCode,
  token
}) {
  const [commitMessage, setCommitMessage] = useState('');
  const [isCommitting, setIsCommitting] = useState(false);
  const [selectedCommit, setSelectedCommit] = useState(null);
  const [commitDetails, setCommitDetails] = useState(null);

  // Determine modified files compared to the last commit
  const getModifiedFiles = () => {
    if (commits.length === 0) {
      // All files are new/modified initially
      return files.map(f => ({ ...f, status: 'Added' }));
    }

    try {
      const lastCommit = commits[0];
      const snapshot = JSON.parse(lastCommit.snapshot);
      const modified = [];

      files.forEach(f => {
        const originalContent = snapshot[f.path];
        if (originalContent === undefined) {
          modified.push({ ...f, status: 'Added' });
        } else if (originalContent !== f.content) {
          modified.push({ ...f, status: 'Modified' });
        }
      });

      return modified;
    } catch (e) {
      return files.map(f => ({ ...f, status: 'Modified' }));
    }
  };

  const modifiedFiles = getModifiedFiles();

  const handleCommitSubmit = async (e) => {
    e.preventDefault();
    if (!commitMessage.trim() || isCommitting) return;

    setIsCommitting(true);
    const success = await onCommit(commitMessage.trim());
    if (success) {
      setCommitMessage('');
    }
    setIsCommitting(false);
  };

  const handleSelectCommit = (commit) => {
    if (selectedCommit === commit.id) {
      setSelectedCommit(null);
      setCommitDetails(null);
      return;
    }
    setSelectedCommit(commit.id);
    try {
      setCommitDetails(JSON.parse(commit.snapshot));
    } catch (e) {
      setCommitDetails(null);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
      
      {/* Panel header */}
      <div className="sidebar-title">
        <span>Source Control: Git</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 5, color: 'var(--text-muted)' }}>
          <GitBranch size={12} />
          <span style={{ textTransform: 'lowercase', fontSize: 10 }}>main</span>
        </div>
      </div>

      <div className="sidebar-content" style={{ flex: 1, display: 'flex', flexDirection: 'column', overflowY: 'auto' }}>
        
        {/* Stage / Commit input box */}
        <div style={{ padding: '10px 15px', borderBottom: '1px solid var(--border-color)', backgroundColor: 'rgba(255,255,255,0.02)' }}>
          <form onSubmit={handleCommitSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <input
              type="text"
              value={commitMessage}
              onChange={e => setCommitMessage(e.target.value)}
              placeholder="Commit message..."
              required
              style={{ fontSize: 12, width: '100%' }}
            />
            <button 
              type="submit" 
              disabled={isCommitting || modifiedFiles.length === 0}
              style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5, fontSize: 11 }}
            >
              <GitCommit size={12} />
              {isCommitting ? 'Committing...' : 'Commit Changes'}
            </button>
          </form>
        </div>

        {/* List of modifications */}
        <div style={{ padding: '12px 15px 0' }}>
          <h4 style={{ fontSize: 11, fontWeight: 'bold', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 8, display: 'flex', justifyItems: 'center', gap: 6 }}>
            <FileDiff size={12} /> Changes ({modifiedFiles.length})
          </h4>
          {modifiedFiles.length === 0 ? (
            <div style={{ fontSize: 12, color: 'var(--text-muted)', padding: '10px 0', display: 'flex', alignItems: 'center', gap: 5 }}>
              <CheckSquare size={13} style={{ color: '#4caf50' }} />
              <span>Workspace clean. No edits to commit.</span>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {modifiedFiles.map(file => (
                <div 
                  key={file.path} 
                  onClick={() => onShowDiff(file)}
                  style={{ display: 'flex', justifyItems: 'center', justifyContent: 'space-between', alignItems: 'center', padding: '5px 8px', borderRadius: 3, cursor: 'pointer', backgroundColor: 'rgba(255,255,255,0.01)', border: '1px solid transparent' }}
                  className="git-file-node"
                  title="Click to view file diff"
                >
                  <span style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <CornerDownRight size={10} style={{ color: 'var(--text-muted)' }} />
                    <span style={{ textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>{file.path}</span>
                  </span>
                  <span style={{ fontSize: 9, fontWeight: 'bold', padding: '1px 4px', borderRadius: 2, backgroundColor: file.status === 'Added' ? 'rgba(76,175,80,0.15)' : 'rgba(255,152,0,0.15)', color: file.status === 'Added' ? '#4caf50' : '#ff9800' }}>
                    {file.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* GitLens Version History logs */}
        <div style={{ borderTop: '1px solid var(--border-color)', marginTop: 20, padding: '15px 15px 10px', flex: 1, display: 'flex', flexDirection: 'column' }}>
          <h4 style={{ fontSize: 11, fontWeight: 'bold', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 10, display: 'flex', justifyItems: 'center', gap: 6 }}>
            <Clock size={12} /> Revision Log (GitLens)
          </h4>
          
          <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
            {commits.length === 0 ? (
              <div style={{ fontSize: 12, color: 'var(--text-muted)', textAlign: 'center', padding: '20px 0' }}>
                No commits recorded.
              </div>
            ) : (
              commits.map(commit => (
                <div key={commit.id} style={{ display: 'flex', flexDirection: 'column', borderBottom: '1px solid var(--border-color)', paddingBottom: 6 }}>
                  <div 
                    onClick={() => handleSelectCommit(commit)}
                    style={{ fontSize: 12, cursor: 'pointer', fontWeight: 600, display: 'flex', flexDirection: 'column', gap: 2 }}
                  >
                    <span style={{ color: 'var(--text-main)' }}>{commit.message}</span>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'var(--text-muted)' }}>
                      <span>by {commit.author}</span>
                      <span>{new Date(commit.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                    </div>
                  </div>

                  {/* Expanded Commit Details */}
                  {selectedCommit === commit.id && commitDetails && (
                    <div style={{ marginTop: 6, paddingLeft: 10, borderLeft: '2px solid var(--accent-color)', display: 'flex', flexDirection: 'column', gap: 3, backgroundColor: 'rgba(0,0,0,0.1)', padding: 5, borderRadius: 2 }}>
                      <span style={{ fontSize: 9, color: 'var(--text-muted)' }}>ID: {commit.id.substring(0,8)}</span>
                      <span style={{ fontSize: 10, fontWeight: 'bold', color: 'var(--text-muted)' }}>SNAPSHOT FILES:</span>
                      {Object.entries(commitDetails).map(([path, content]) => (
                        <div 
                          key={path} 
                          onClick={() => {
                            // Show file diff or view snapshot file
                            onShowDiff({ path, content: content });
                          }}
                          style={{ fontSize: 11, cursor: 'pointer', color: 'var(--accent-color)', textDecoration: 'underline' }}
                        >
                          {path}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

      </div>
    </div>
  );
}
