const { createClient } = require('redis');
async function test() {
  const pub = createClient({ url: 'redis://localhost:6379' });
  const sub = createClient({ url: 'redis://localhost:6379' });
  await pub.connect();
  await sub.connect();
  
  await sub.subscribe('test_chan', (msg) => {
    console.log('Received:', msg);
  });
  console.log('Subscribed. Publishing...');
  await pub.publish('test_chan', 'Hello world');
  
  setTimeout(() => {
    pub.disconnect();
    sub.disconnect();
  }, 1000);
}
test().catch(console.error);
