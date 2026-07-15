import React, { useState } from 'react';
import { Sparkles, Send, Brain, Bot, Key, Bug, RefreshCcw, HelpCircle } from 'lucide-react';

const renderMessageText = (text) => {
  const parts = [];
  const regex = /```(\w*)\n([\s\S]*?)```/g;
  let lastIndex = 0;
  let match;

  while ((match = regex.exec(text)) !== null) {
    const matchIndex = match.index;
    
    if (matchIndex > lastIndex) {
      parts.push({
        type: 'text',
        content: text.substring(lastIndex, matchIndex)
      });
    }

    parts.push({
      type: 'code',
      language: match[1] || 'code',
      content: match[2]
    });

    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push({
      type: 'text',
      content: text.substring(lastIndex)
    });
  }

  if (parts.length === 0) {
    parts.push({
      type: 'text',
      content: text
    });
  }

  return parts;
};

export default function GeminiPanel({
  files,
  activeFilePath,
  token,
  backendUrl,
  onInjectCode,
  onCreateFileAndInject
}) {
  const [chatMessages, setChatMessages] = useState([
    { role: 'model', text: 'Hello! I am your Gemini Code Assistant. You can ask me to write functions, refactor code, find bugs, or vibe code directly into your active editor!' }
  ]);
  const [userInput, setUserInput] = useState('');
  const [vibeInput, setVibeInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isVibeLoading, setIsVibeLoading] = useState(false);

  const activeFile = files.find(f => f.path === activeFilePath);

  const handleCreateFileFromCode = (codeContent) => {
    const filename = prompt('Enter a path/filename for the new file (e.g. index.html or src/utils.js):');
    if (!filename || !filename.trim()) return;
    if (onCreateFileAndInject) {
      onCreateFileAndInject(filename.trim(), codeContent);
    }
  };

  // Calls Google Gemini REST Endpoint on the Node Backend
  const callGeminiAPI = async (prompt, isSystemInstructions = true) => {
    const apiEndpoint = `${backendUrl}/api/gemini/chat`;

    // Inject workspace files content as system/context guidance
    const filesContext = files.map(f => `--- FILE: ${f.path} ---\n${f.content}`).join('\n\n');
    const fullSystemPrompt = `You are Antigravity Gemini Code Assist, an advanced AI coding assistant embedded inside a VS Code-like collaborative web editor called "Gravity Studios".

IMPORTANT CAPABILITIES:
- You CAN and SHOULD write, create, modify, and generate any code the user asks for.
- When users ask you to "create a file", "write code", or "build something", you MUST provide the complete code directly. Never say you cannot create files — the user will copy your code or use the Vibe Code feature to inject it into their editor.
- You have access to all the project workspace files listed below.
- The user can use "Vibe Code" to automatically inject your code directly into their active open file.
- Always provide complete, working, production-quality code when asked.

PROJECT WORKSPACE FILES:
${filesContext}

Active open file: ${activeFilePath || 'None'}
Active file content:
${activeFile ? activeFile.content : 'No active file open.'}

INSTRUCTIONS:
- Always provide code when asked. Never refuse to write code or say "I cannot create files".
- Write high-quality, modern, well-structured code.
- Explain technical terms cleanly and keep answers concise.
- When providing code, use proper markdown code blocks with language identifiers.`;

    const requestBody = {
      contents: [
        {
          role: 'user',
          parts: [
            { text: `${fullSystemPrompt}\n\nUser request: ${prompt}` }
          ]
        }
      ],
      generationConfig: {
        temperature: 0.2,
        topP: 0.95,
        maxOutputTokens: 2048
      }
    };

    const response = await fetch(apiEndpoint, {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify(requestBody)
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || 'Gemini API request failed');
    }

    return data.candidates?.[0]?.content?.parts?.[0]?.text || 'No response returned from Gemini.';
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!userInput.trim() || isLoading) return;

    const userText = userInput.trim();
    setUserInput('');
    setChatMessages(prev => [...prev, { role: 'user', text: userText }]);
    setIsLoading(true);

    try {
      const reply = await callGeminiAPI(userText);
      setChatMessages(prev => [...prev, { role: 'model', text: reply }]);
    } catch (err) {
      setChatMessages(prev => [...prev, { role: 'model', text: `❌ Error: ${err.message}` }]);
    } finally {
      setIsLoading(false);
    }
  };

  // VIBE CODING: Asks Gemini to update/write code and injects it directly
  const handleVibeCode = async (e) => {
    e.preventDefault();
    if (!vibeInput.trim() || isVibeLoading || !activeFilePath) return;

    const vibePrompt = vibeInput.trim();
    setVibeInput('');
    setIsVibeLoading(true);

    try {
      const instructions = `The user wants to VIBE CODE this change: "${vibePrompt}".
Please write the complete code for the file "${activeFilePath}" with the user's modifications implemented.
Return ONLY the raw code content. DO NOT wrap the code in markdown formatting ticks like \`\`\`javascript or \`\`\`. Do not include comments, descriptions, or explanations. Just start directly with the source code so we can inject it directly into the editor model.`;

      const responseCode = await callGeminiAPI(instructions, false);
      
      // Clean up markdown quotes if Gemini returned them anyway
      let cleanCode = responseCode.trim();
      if (cleanCode.startsWith('```')) {
        cleanCode = cleanCode.replace(/^```[a-zA-Z]*\n/, '').replace(/\n```$/, '');
      }

      onInjectCode(cleanCode);
      
      // Post success bubble to chat
      setChatMessages(prev => [...prev, {
        role: 'model',
        text: `✨ Vibe Coded successfully in ${activeFilePath}! I injected the requested modifications directly.`
      }]);
    } catch (err) {
      alert(`Vibe Code Error: ${err.message}`);
    } finally {
      setIsVibeLoading(false);
    }
  };

  const handleQuickAction = async (actionType) => {
    if (isLoading || !activeFilePath) return;
    setIsLoading(true);

    let prompt = '';
    switch (actionType) {
      case 'explain':
        prompt = `Explain the code structure in the file "${activeFilePath}" and describe what its core logic does.`;
        break;
      case 'bugs':
        prompt = `Scan the file "${activeFilePath}" for potential software bugs, logical gaps, variables scope errors, or memory leaks, and list them clearly.`;
        break;
      case 'refactor':
        prompt = `Suggest refactoring optimizations for the file "${activeFilePath}" to improve complexity, readability, and performance.`;
        break;
      default:
        return;
    }

    setChatMessages(prev => [...prev, { role: 'user', text: `Gemini: ${actionType} code.` }]);

    try {
      const reply = await callGeminiAPI(prompt);
      setChatMessages(prev => [...prev, { role: 'model', text: reply }]);
    } catch (err) {
      setChatMessages(prev => [...prev, { role: 'model', text: `❌ Error: ${err.message}` }]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="gemini-panel">
      {/* Panel Header */}
      <div style={{ padding: '10px 15px', borderBottom: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', gap: 8, backgroundColor: 'var(--titlebar-bg)' }}>
        <Sparkles size={16} style={{ color: 'var(--accent-color)' }} />
        <span style={{ fontWeight: 600, fontSize: 13 }}>Gemini Code Assist</span>
      </div>

      {/* Quick Actions Panel */}
      <div style={{ display: 'flex', borderBottom: '1px solid var(--border-color)', padding: 6, gap: 5, overflowX: 'auto', backgroundColor: 'var(--bg-editor)' }}>
        <button 
          className="secondary" 
          onClick={() => handleQuickAction('explain')} 
          disabled={!activeFilePath || isLoading}
          style={{ fontSize: 10, padding: '3px 8px', display: 'flex', alignItems: 'center', gap: 4, whiteSpace: 'nowrap' }}
        >
          <HelpCircle size={10} /> Explain
        </button>
        <button 
          className="secondary" 
          onClick={() => handleQuickAction('bugs')} 
          disabled={!activeFilePath || isLoading}
          style={{ fontSize: 10, padding: '3px 8px', display: 'flex', alignItems: 'center', gap: 4, whiteSpace: 'nowrap' }}
        >
          <Bug size={10} /> Find Bugs
        </button>
        <button 
          className="secondary" 
          onClick={() => handleQuickAction('refactor')} 
          disabled={!activeFilePath || isLoading}
          style={{ fontSize: 10, padding: '3px 8px', display: 'flex', alignItems: 'center', gap: 4, whiteSpace: 'nowrap' }}
        >
          <RefreshCcw size={10} /> Refactor
        </button>
      </div>

      {/* Chat Messages */}
      <div className="chat-messages">
        {chatMessages.map((msg, i) => (
          <div key={i} className={`message-bubble ${msg.role === 'user' ? 'user' : 'ai'}`}>
            {msg.role === 'model' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginBottom: 4, fontWeight: 'bold', fontSize: 10, color: 'var(--accent-color)' }}>
                <Bot size={12} /> Gemini
              </div>
            )}
            <div style={{ wordBreak: 'break-word' }}>
              {renderMessageText(msg.text).map((part, index) => {
                if (part.type === 'text') {
                  return (
                    <div key={index} style={{ whiteSpace: 'pre-wrap', marginBottom: 8, fontSize: 12 }}>
                      {part.content}
                    </div>
                  );
                } else {
                  return (
                    <div key={index} className="chat-code-block" style={{
                      margin: '10px 0',
                      border: '1px solid var(--border-color)',
                      borderRadius: 6,
                      overflow: 'hidden',
                      backgroundColor: 'var(--bg-editor)'
                    }}>
                      <div className="code-block-header" style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '6px 10px',
                        backgroundColor: 'var(--titlebar-bg)',
                        borderBottom: '1px solid var(--border-color)',
                        fontSize: 10,
                        color: 'var(--text-muted)'
                      }}>
                        <span style={{ fontFamily: 'var(--code-font), monospace', textTransform: 'uppercase' }}>
                          {part.language}
                        </span>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button 
                            type="button" 
                            className="secondary"
                            style={{ padding: '2px 6px', fontSize: 10 }}
                            onClick={() => {
                              navigator.clipboard.writeText(part.content);
                              alert('Code copied to clipboard!');
                            }}
                          >
                            Copy
                          </button>
                          <button 
                            type="button"
                            style={{ padding: '2px 6px', fontSize: 10, backgroundColor: 'var(--accent-color)', color: 'white' }}
                            onClick={() => handleCreateFileFromCode(part.content)}
                          >
                            Create File
                          </button>
                          {activeFilePath && (
                            <button 
                              type="button"
                              className="secondary"
                              style={{ padding: '2px 6px', fontSize: 10 }}
                              onClick={() => onInjectCode(part.content)}
                            >
                              Inject
                            </button>
                          )}
                        </div>
                      </div>
                      <pre style={{
                        margin: 0,
                        padding: 10,
                        overflowX: 'auto',
                        fontFamily: 'var(--code-font), monospace',
                        fontSize: 11,
                        lineHeight: 1.4,
                        color: 'var(--text-main)',
                        backgroundColor: '#1e1e1e'
                      }}>
                        <code>{part.content}</code>
                      </pre>
                    </div>
                  );
                }
              })}
            </div>
          </div>
        ))}
        {isLoading && (
          <div className="message-bubble ai" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Brain size={14} style={{ animation: 'pulse 1.5s infinite' }} />
            <span>Thinking...</span>
          </div>
        )}
      </div>

      {/* VIBE CODING INPUT (In-editor automation) */}
      <div style={{ borderTop: '1px solid var(--border-color)', padding: 12, backgroundColor: 'rgba(0, 122, 204, 0.05)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 6 }}>
          <Sparkles size={13} style={{ color: 'var(--accent-color)' }} />
          <span style={{ fontSize: 11, fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: 0.5 }}>Vibe Programming Mode</span>
        </div>
        <form onSubmit={handleVibeCode} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <textarea
            value={vibeInput}
            onChange={e => setVibeInput(e.target.value)}
            placeholder={activeFilePath ? `Describe a change to write in "${activeFilePath.split('/').pop()}"...` : 'Open a file to vibe code.'}
            disabled={!activeFilePath || isVibeLoading}
            rows={2}
            style={{ fontSize: 12, width: '100%', resize: 'none' }}
          />
          <button 
            type="submit" 
            disabled={!vibeInput.trim() || isVibeLoading || !activeFilePath}
            style={{ fontSize: 11, display: 'flex', alignItems: 'center', justifyItems: 'center', justifyContent: 'center', gap: 6 }}
          >
            {isVibeLoading ? 'Injecting AI Code...' : 'Vibe Code!'}
          </button>
        </form>
      </div>

      {/* Standard Chat Input Form */}
      <form onSubmit={handleSendMessage} className="chat-input-area">
        <div style={{ display: 'flex', gap: 6 }}>
          <input
            type="text"
            value={userInput}
            onChange={e => setUserInput(e.target.value)}
            placeholder="Ask Gemini a coding question..."
            disabled={isLoading}
            style={{ flex: 1, fontSize: 12 }}
          />
          <button type="submit" disabled={!userInput.trim() || isLoading} style={{ padding: '6px 10px' }}>
            <Send size={13} />
          </button>
        </div>
      </form>
    </div>
  );
}
