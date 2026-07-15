import React, { useState, useEffect, useRef } from 'react';
import { Volume2, Mic, MicOff, Users, PhoneCall, PhoneOff, ShieldAlert } from 'lucide-react';

export default function AudioPanel({
  user,
  projectCode,
  socket,
  presenceUsers,
  myMicMuted,
  onToggleMicMute
}) {
  const [inCall, setInCall] = useState(false);
  const [peers, setPeers] = useState({}); // socketId -> RTCPeerConnection
  const [remoteStreams, setRemoteStreams] = useState({}); // socketId -> MediaStream
  const [speakingUsers, setSpeakingUsers] = useState({}); // socketId -> boolean

  const localStreamRef = useRef(null);
  const audioContextRef = useRef(null);
  const analyserRef = useRef(null);
  const animationFrameRef = useRef(null);
  const peerConnectionsRef = useRef({}); // Keep peer references in ref for handlers

  // Peer configuration
  const rtcConfig = {
    iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
  };

  // Toggle voice call join/leave
  const handleToggleCall = async () => {
    if (inCall) {
      disconnectCall();
    } else {
      await connectCall();
    }
  };

  const connectCall = async () => {
    try {
      // 1. Get local mic stream
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      localStreamRef.current = stream;
      setInCall(true);

      // Apply initial mute state
      stream.getAudioTracks().forEach(track => {
        track.enabled = !myMicMuted;
      });

      // 2. Setup voice analysis for speaking indicator
      setupVoiceAnalyser(stream);

      // 3. Register WebRTC signaling handlers
      socket.on('signal', handleReceiveSignal);
      
      // 4. Initiate peer connections to all existing users in the room
      // Filter out our own socket
      const otherUsers = presenceUsers.filter(u => u.socketId !== socket.id);
      otherUsers.forEach(peerUser => {
        initiatePeerConnection(peerUser.socketId, stream);
      });

      // Let others know we joined call
      socket.emit('audio-state-change', {
        roomCode: projectCode,
        isMuted: myMicMuted,
        isSpeaking: false
      });

      console.log('🎙️ Joined voice channel successfully');
    } catch (err) {
      console.error('Failed to get mic access:', err);
      alert('Microphone access denied. Voice chat disabled.');
    }
  };

  const disconnectCall = () => {
    setInCall(false);
    
    // Stop mic stream
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach(track => track.stop());
      localStreamRef.current = null;
    }

    // Stop speaking analyzer
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
    }
    if (audioContextRef.current) {
      audioContextRef.current.close();
      audioContextRef.current = null;
    }

    // Clean up peer connections
    Object.entries(peerConnectionsRef.current).forEach(([socketId, pc]) => {
      pc.close();
    });
    peerConnectionsRef.current = {};
    setPeers({});
    setRemoteStreams({});
    setSpeakingUsers({});

    socket.off('signal', handleReceiveSignal);
    
    // Let others know we left
    socket.emit('audio-state-change', {
      roomCode: projectCode,
      isMuted: true,
      isSpeaking: false
    });
  };

  // Setup WebRTC peer
  const initiatePeerConnection = (targetSocketId, stream) => {
    if (peerConnectionsRef.current[targetSocketId]) return;

    const pc = new RTCPeerConnection(rtcConfig);
    peerConnectionsRef.current[targetSocketId] = pc;
    setPeers(prev => ({ ...prev, [targetSocketId]: pc }));

    // Add local mic track
    stream.getTracks().forEach(track => pc.addTrack(track, stream));

    // Handle ICE candidates
    pc.onicecandidate = (event) => {
      if (event.candidate) {
        socket.emit('signal', {
          toSocketId: targetSocketId,
          signal: { type: 'candidate', candidate: event.candidate }
        });
      }
    };

    // Receive remote stream
    pc.ontrack = (event) => {
      setRemoteStreams(prev => ({
        ...prev,
        [targetSocketId]: event.streams[0]
      }));
    };

    // Create SDP offer
    pc.createOffer()
      .then(offer => pc.setLocalDescription(offer))
      .then(() => {
        socket.emit('signal', {
          toSocketId: targetSocketId,
          signal: { type: 'offer', offer: pc.localDescription }
        });
      });
  };

  // Handle incoming signaling SDP/candidates
  const handleReceiveSignal = async ({ fromSocketId, signal }) => {
    let pc = peerConnectionsRef.current[fromSocketId];

    // If peer connection does not exist, create it (incoming request)
    if (!pc) {
      pc = new RTCPeerConnection(rtcConfig);
      peerConnectionsRef.current[fromSocketId] = pc;
      setPeers(prev => ({ ...prev, [fromSocketId]: pc }));

      // Add local stream if we are in the call
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach(track => pc.addTrack(track, localStreamRef.current));
      }

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          socket.emit('signal', {
            toSocketId: fromSocketId,
            signal: { type: 'candidate', candidate: event.candidate }
          });
        }
      };

      pc.ontrack = (event) => {
        setRemoteStreams(prev => ({
          ...prev,
          [fromSocketId]: event.streams[0]
        }));
      };
    }

    // Process Signal
    try {
      if (signal.type === 'offer') {
        await pc.setRemoteDescription(new RTCSessionDescription(signal.offer));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit('signal', {
          toSocketId: fromSocketId,
          signal: { type: 'answer', answer }
        });
      } else if (signal.type === 'answer') {
        await pc.setRemoteDescription(new RTCSessionDescription(signal.answer));
      } else if (signal.type === 'candidate') {
        await pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
      }
    } catch (err) {
      console.error('Error handling WebRTC signaling data:', err);
    }
  };

  // Analyze microphone frequency data for speech activity
  const setupVoiceAnalyser = (stream) => {
    const audioContext = new (window.AudioContext || window.webkitAudioContext)();
    audioContextRef.current = audioContext;

    const source = audioContext.createMediaStreamSource(stream);
    const analyser = audioContext.createAnalyser();
    analyser.fftSize = 512;
    source.connect(analyser);
    analyserRef.current = analyser;

    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);

    let wasSpeaking = false;

    const checkVolume = () => {
      if (!inCall || !analyserRef.current) return;
      analyserRef.current.getByteFrequencyData(dataArray);

      // Calculate root mean square (RMS) amplitude
      let total = 0;
      for (let i = 0; i < bufferLength; i++) {
        total += dataArray[i] * dataArray[i];
      }
      const rms = Math.sqrt(total / bufferLength);
      const isSpeaking = rms > 15; // Threshold for vocal trigger

      if (isSpeaking !== wasSpeaking) {
        wasSpeaking = isSpeaking;
        // Broadcast voice change
        socket.emit('audio-state-change', {
          roomCode: projectCode,
          isMuted: myMicMuted,
          isSpeaking
        });
        
        // Update local speaking state
        setSpeakingUsers(prev => ({ ...prev, [socket.id]: isSpeaking }));
      }

      animationFrameRef.current = requestAnimationFrame(checkVolume);
    };

    checkVolume();
  };

  // Sync mic track state when local mute state changes
  useEffect(() => {
    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach(track => {
        track.enabled = !myMicMuted;
      });

      socket.emit('audio-state-change', {
        roomCode: projectCode,
        isMuted: myMicMuted,
        isSpeaking: false
      });
    }
  }, [myMicMuted]);

  // Sync remote audio state updates from WebSocket
  useEffect(() => {
    if (!socket) return;

    const handleRemoteAudioChange = ({ socketId, isMuted, isSpeaking }) => {
      setSpeakingUsers(prev => ({ ...prev, [socketId]: isSpeaking }));
    };

    socket.on('audio-state-change', handleRemoteAudioChange);

    return () => {
      socket.off('audio-state-change', handleRemoteAudioChange);
    };
  }, [socket]);

  // Handle cleanup on unmount
  useEffect(() => {
    return () => {
      disconnectCall();
    };
  }, []);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div className="sidebar-title">
        <span>Voice Channel (Discord)</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 5, color: '#4caf50' }}>
          <Volume2 size={12} />
          <span style={{ fontSize: 9 }}>Active Channel</span>
        </div>
      </div>

      <div className="sidebar-content" style={{ padding: 15, display: 'flex', flexDirection: 'column', gap: 20 }}>
        
        {/* Voice channel join toggler */}
        <div style={{ backgroundColor: 'rgba(255,255,255,0.02)', padding: 15, borderRadius: 5, border: '1px solid var(--border-color)', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 13, fontWeight: 'bold' }}>Studio Audio Room</span>
            <span style={{ fontSize: 11, color: inCall ? '#4caf50' : 'var(--text-muted)' }}>
              {inCall ? 'Connected Voice' : 'Disconnected'}
            </span>
          </div>

          <button 
            onClick={handleToggleCall}
            style={{ 
              backgroundColor: inCall ? '#ff5555' : '#4caf50', 
              display: 'flex', 
              alignItems: 'center', 
              justifyContent: 'center', 
              gap: 8 
            }}
          >
            {inCall ? (
              <>
                <PhoneOff size={14} /> Leave Voice Channel
              </>
            ) : (
              <>
                <PhoneCall size={14} /> Join Voice Channel
              </>
            )}
          </button>
        </div>

        {/* Microphone Mute Buttons */}
        {inCall && (
          <div style={{ display: 'flex', gap: 10 }}>
            <button 
              onClick={onToggleMicMute}
              style={{ 
                flex: 1, 
                backgroundColor: myMicMuted ? '#ff9800' : 'var(--accent-color)',
                display: 'flex', 
                alignItems: 'center', 
                justifyContent: 'center', 
                gap: 6
              }}
            >
              {myMicMuted ? (
                <>
                  <MicOff size={13} /> Mic: Muted
                </>
              ) : (
                <>
                  <Mic size={13} /> Mic: Unmuted
                </>
              )}
            </button>
          </div>
        )}

        {/* Participants User List */}
        <div>
          <h4 style={{ fontSize: 11, fontWeight: 'bold', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
            <Users size={12} /> Call Members ({presenceUsers.length})
          </h4>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {presenceUsers.map(pUser => {
              const isSpeaking = speakingUsers[pUser.socketId];
              const isMuted = pUser.isMuted;
              const isMe = socket && pUser.socketId === socket.id;

              return (
                <div key={pUser.socketId} className="voice-participant" style={{ padding: '4px 6px', borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.01)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div className="voice-avatar-container">
                      <div className={`voice-avatar ${isSpeaking ? 'speaking' : ''}`} style={{ fontSize: 12, width: 28, height: 28 }}>
                        {pUser.username.substring(0, 2).toUpperCase()}
                      </div>
                      <div className="presence-dot"></div>
                    </div>
                    <span style={{ fontSize: 13 }}>
                      {pUser.username} {isMe ? '(You)' : ''}
                    </span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                    {isMuted && <MicOff size={12} style={{ color: '#ff9800' }} />}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Dynamic HTML Audio Players list for mesh audio streams */}
        <div style={{ display: 'none' }}>
          {Object.entries(remoteStreams).map(([socketId, stream]) => (
            <AudioPlayer key={socketId} stream={stream} />
          ))}
        </div>

      </div>
    </div>
  );
}

// Sub-component wrapper to play HTML5 remote streams
function AudioPlayer({ stream }) {
  const audioRef = useRef(null);

  useEffect(() => {
    if (audioRef.current && stream) {
      audioRef.current.srcObject = stream;
    }
  }, [stream]);

  return <audio ref={audioRef} autoPlay />;
}
