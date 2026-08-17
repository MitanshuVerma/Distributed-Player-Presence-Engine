const http = require('http');
const WebSocket = require('ws');
const { Client } = require('pg');

// Initialize database client
const dbClient = new Client({
  user: 'presence_user',
  host: 'localhost',
  database: 'presence_db',
  password: 'presence_password',
  port: 5432,
});

dbClient.connect().catch(err => console.error('Database connection error:', err));

// Basic HTTP server for WS attachment
const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/plain' });
  res.end('Player Presence WebSocket Server\n');
});

const wss = new WebSocket.Server({ server });

// Map to track active user connections: Map<UserId, WebSocket>
// This is crucial for routing presence updates to specific connected users.
const activeConnections = new Map();

wss.on('connection', (ws) => {
  let authenticatedUserId = null;

  console.log('New client connected. Waiting for authentication...');

  ws.on('message', async (message) => {
    try {
      const data = JSON.parse(message);

      // Handle Authentication
      if (data.type === 'authenticate') {
        const userId = data.user_id;
        
        if (!userId) {
          ws.send(JSON.stringify({ error: 'Missing user_id in authentication payload.' }));
          return ws.close(1008, 'Policy Violation: Missing user_id');
        }

        // Verify user exists in the database
        const userRes = await dbClient.query('SELECT username FROM users WHERE user_id = $1', [userId]);
        
        if (userRes.rows.length === 0) {
          console.log(`Authentication failed for user_id: ${userId}`);
          ws.send(JSON.stringify({ error: 'User not found.' }));
          return ws.close(1008, 'Policy Violation: Invalid user_id');
        }

        authenticatedUserId = userId;
        activeConnections.set(authenticatedUserId, ws);
        
        console.log(`User ${userRes.rows[0].username} (${authenticatedUserId}) authenticated successfully.`);

        // Fetch user's friends list
        const friendsRes = await dbClient.query('SELECT friend_id FROM friendships WHERE user_id = $1', [userId]);
        const friendsList = friendsRes.rows.map(row => row.friend_id);

        // Acknowledge connection and send friends list
        ws.send(JSON.stringify({
          type: 'authenticated',
          message: 'Successfully authenticated.',
          friends: friendsList
        }));

      // Handle Status Updates
      } else if (data.type === 'status_update') {
        if (!authenticatedUserId) {
          return ws.send(JSON.stringify({ error: 'Not authenticated. Please authenticate first.' }));
        }

        const newStatus = data.status; // e.g., 'In-Game', 'Online', 'In-Queue'
        console.log(`[Status Update] User ${authenticatedUserId} is now: ${newStatus}`);
        
        // In a complete implementation, we would broadcast this to the user's friends here
        // by looking up their friend IDs in the activeConnections map and sending the status payload.
      } else {
         console.warn(`Unknown message type received: ${data.type}`);
      }
    } catch (err) {
      console.error('Error processing message:', err.message);
      ws.send(JSON.stringify({ error: 'Invalid payload format.' }));
    }
  });

  ws.on('close', () => {
    if (authenticatedUserId) {
      console.log(`User ${authenticatedUserId} disconnected.`);
      activeConnections.delete(authenticatedUserId);
    } else {
      console.log('Unauthenticated client disconnected.');
    }
  });
});

const PORT = process.env.PORT || 8080;
server.listen(PORT, () => {
  console.log(`WebSocket server listening on ws://localhost:${PORT}`);
});
