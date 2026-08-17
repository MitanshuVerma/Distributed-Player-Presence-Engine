const WebSocket = require('ws');

// A valid user_id from the seed data (Faker)
const TEST_USER_ID = '11111111-1111-1111-1111-111111111111';
const SERVER_URL = 'ws://localhost:8080';

const ws = new WebSocket(SERVER_URL);

ws.on('open', () => {
  console.log('Connected to the WebSocket server.');
  
  // 1. Authenticate immediately upon connection
  const authPayload = {
    type: 'authenticate',
    user_id: TEST_USER_ID
  };
  
  console.log(`Sending authentication payload for ${TEST_USER_ID}...`);
  ws.send(JSON.stringify(authPayload));

  // 2. Send a status update 2 seconds after connecting
  setTimeout(() => {
    const statusPayload = {
      type: 'status_update',
      status: 'In-Game'
    };
    
    console.log('Sending status update: In-Game...');
    ws.send(JSON.stringify(statusPayload));
  }, 2000);
});

ws.on('message', (data) => {
  const parsedData = JSON.parse(data);
  console.log('Received message from server:', parsedData);
});

ws.on('close', () => {
  console.log('Disconnected from the server.');
  process.exit(0);
});

ws.on('error', (err) => {
  console.error('WebSocket error:', err.message);
});
