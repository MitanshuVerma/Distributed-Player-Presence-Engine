import { useState, useEffect, useRef } from 'react';
import { User, Activity, Play, Clock, CheckCircle2, LogOut, Users } from 'lucide-react';
import './index.css';

const TEST_PLAYER_TAG = 'Faker#NA1';
const SERVER_URL = 'ws://localhost:8080';

const STATUS_CONFIG = {
  'Online': { icon: CheckCircle2, color: 'var(--color-success)', label: 'Online' },
  'In-Queue': { icon: Clock, color: 'var(--color-warning)', label: 'In Queue' },
  'In-Game': { icon: Play, color: 'var(--color-danger)', label: 'In Game' },
  'Offline': { icon: User, color: '#666', label: 'Offline' } // Default for friends initially
};

function App() {
  const [ws, setWs] = useState(null);
  const [connectionState, setConnectionState] = useState('disconnected'); // disconnected, connecting, connected
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  
  const [playerTag, setPlayerTag] = useState(TEST_PLAYER_TAG);
  const [currentStatus, setCurrentStatus] = useState('Online');
  const [friends, setFriends] = useState([]); // Array of { user_id, player_tag, status }
  const [error, setError] = useState('');
  const [logs, setLogs] = useState([]);

  const logsEndRef = useRef(null);

  const addLog = (msg) => {
    setLogs(prev => [...prev, { time: new Date().toLocaleTimeString(), msg }]);
  };

  useEffect(() => {
    if (logsEndRef.current) {
      logsEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logs]);

  useEffect(() => {
    return () => {
      if (ws) ws.close();
    };
  }, [ws]);

  const handleConnect = (e) => {
    e.preventDefault();
    if (!playerTag.trim() || !playerTag.includes('#')) {
      setError('Please enter a valid Player Tag (e.g., Name#Tag)');
      return;
    }
    setError('');
    setConnectionState('connecting');
    addLog(`Attempting connection to ${SERVER_URL}...`);

    const socket = new WebSocket(SERVER_URL);

    socket.onopen = () => {
      setConnectionState('connected');
      addLog('WebSocket connection opened.');
      
      const authPayload = { type: 'authenticate', player_tag: playerTag };
      addLog(`Sending auth payload for user: ${playerTag}`);
      socket.send(JSON.stringify(authPayload));
    };

    socket.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        addLog(`Received: ${JSON.stringify(data)}`);

        if (data.error) {
          setError(data.error);
          socket.close();
        } else if (data.type === 'authenticated') {
          setIsAuthenticated(true);
          
          // Map friends list to use actual status from backend, or default to 'Offline'
          const initialFriendsList = (data.friends || []).map(f => ({
            ...f,
            status: f.status || 'Offline' 
          }));
          setFriends(initialFriendsList);
          
        } else if (data.type === 'status_update') {
          // A friend updated their status!
          setFriends(prevFriends => 
            prevFriends.map(friend => 
              friend.user_id === data.user_id 
                ? { ...friend, status: data.status } 
                : friend
            )
          );
          addLog(`Friend status update applied: ${data.user_id} is now ${data.status}`);
        }
      } catch (err) {
        console.error('Failed to parse message', err);
      }
    };

    socket.onclose = () => {
      setConnectionState('disconnected');
      setIsAuthenticated(false);
      setWs(null);
      addLog('WebSocket connection closed.');
    };

    socket.onerror = () => {
      setError('WebSocket connection error. Is the server running?');
      setConnectionState('disconnected');
      setIsAuthenticated(false);
      addLog('WebSocket error occurred.');
    };

    setWs(socket);
  };

  const handleDisconnect = () => {
    if (ws) {
      ws.close();
    }
  };

  const handleStatusChange = (newStatus) => {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    setCurrentStatus(newStatus);
    
    const statusPayload = {
      type: 'status_update',
      status: newStatus
    };
    ws.send(JSON.stringify(statusPayload));
    addLog(`Sent status update: ${newStatus}`);
  };

  if (!isAuthenticated) {
    return (
      <div className="login-container">
        <div className="login-card">
          <div className="login-header">
            <Activity className="login-icon" />
            <h1>Player Presence</h1>
            <p>Connect to the distributed service</p>
          </div>
          
          <form onSubmit={handleConnect} className="login-form">
            <div className="input-group">
              <label>Player Tag</label>
              <input 
                type="text" 
                value={playerTag} 
                onChange={(e) => setPlayerTag(e.target.value)}
                placeholder="GameName#TagLine"
                spellCheck="false"
              />
            </div>
            
            {error && <div className="error-message">{error}</div>}
            
            <button 
              type="submit" 
              className="btn-primary" 
              disabled={connectionState === 'connecting'}
            >
              {connectionState === 'connecting' ? 'Connecting...' : 'Connect'}
            </button>
          </form>
          
          <div className="login-footer">
            <span>Server: ws://localhost:8080</span>
          </div>
        </div>
      </div>
    );
  }

  const StatusIcon = STATUS_CONFIG[currentStatus].icon;

  return (
    <div className="dashboard-layout">
      <header className="dashboard-header">
        <div className="header-brand">
          <Activity className="brand-icon" />
          <h2>Presence Service</h2>
        </div>
        <button onClick={handleDisconnect} className="btn-logout">
          <LogOut size={16} /> Disconnect
        </button>
      </header>

      <main className="dashboard-content">
        <div className="profile-section">
          <div className="profile-card">
            <div className="profile-info">
              <div className="avatar-placeholder">
                <User size={32} />
                <div className="status-indicator-badge" style={{ backgroundColor: STATUS_CONFIG[currentStatus].color }}></div>
              </div>
              <div className="profile-details">
                <h3>Your Status</h3>
                <span className="profile-id">{playerTag}</span>
              </div>
            </div>

            <div className="status-controls">
              {['Online', 'In-Queue', 'In-Game'].map(statusKey => {
                const config = STATUS_CONFIG[statusKey];
                const Icon = config.icon;
                const isActive = currentStatus === statusKey;
                return (
                  <button
                    key={statusKey}
                    onClick={() => handleStatusChange(statusKey)}
                    className={`status-btn ${isActive ? 'active' : ''}`}
                    style={{ '--status-color': config.color }}
                  >
                    <Icon size={16} />
                    {config.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="main-grid">
          <div className="friends-panel card">
            <div className="card-header">
              <Users size={18} />
              <h3>Friends List</h3>
            </div>
            <div className="friends-list">
              {friends.length === 0 ? (
                <div className="empty-state">No friends found.</div>
              ) : (
                friends.map(friend => {
                  const friendStatusConfig = STATUS_CONFIG[friend.status] || STATUS_CONFIG['Offline'];
                  const [name, tag] = friend.player_tag.split('#');

                  return (
                    <div key={friend.user_id} className="friend-item">
                      <div className="friend-avatar">
                        <User size={20} />
                        <div 
                          className="status-indicator-badge" 
                          style={{ backgroundColor: friendStatusConfig.color }}
                          title={friend.status}
                        ></div>
                      </div>
                      <div className="friend-details">
                        <span className="friend-name">{name}</span>
                        <span className="friend-id">#{tag}</span>
                      </div>
                      <div className="friend-status-text" style={{ color: friendStatusConfig.color, marginLeft: 'auto', fontSize: '0.85rem' }}>
                        {friendStatusConfig.label}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="logs-panel card">
            <div className="card-header">
              <Activity size={18} />
              <h3>Connection Logs</h3>
            </div>
            <div className="logs-container">
              {logs.map((log, i) => (
                <div key={i} className="log-entry">
                  <span className="log-time">[{log.time}]</span>
                  <span className="log-msg">{log.msg}</span>
                </div>
              ))}
              <div ref={logsEndRef} />
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

export default App;
