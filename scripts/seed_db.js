const fs = require('fs');
const path = require('path');
const csv = require('csv-parser');
const { Client } = require('pg');

// Database connection configuration matching docker-compose.yml
const client = new Client({
  user: 'presence_user',
  host: 'localhost',
  database: 'presence_db',
  password: 'presence_password',
  port: 5432,
});

async function seedDatabase() {
  try {
    await client.connect();
    console.log('Connected to PostgreSQL database.');

    // 1. Seed users
    const users = [];
    await new Promise((resolve, reject) => {
      fs.createReadStream(path.join(__dirname, '../users_seed.csv'))
        .pipe(csv())
        .on('data', (row) => users.push(row))
        .on('end', resolve)
        .on('error', reject);
    });

    console.log(`Parsed ${users.length} users from CSV.`);
    for (const user of users) {
      // Insert with ON CONFLICT DO NOTHING to allow safe re-runs
      await client.query(
        'INSERT INTO users (user_id, player_tag, username) VALUES ($1, $2, $3) ON CONFLICT (user_id) DO NOTHING',
        [user.user_id, user.player_tag, user.username]
      );
    }
    console.log('Users inserted successfully.');

    // 2. Seed friendships
    const friendships = [];
    await new Promise((resolve, reject) => {
      fs.createReadStream(path.join(__dirname, '../friendships_seed.csv'))
        .pipe(csv())
        .on('data', (row) => friendships.push(row))
        .on('end', resolve)
        .on('error', reject);
    });

    console.log(`Parsed ${friendships.length} friendships from CSV.`);
    for (const friendship of friendships) {
      await client.query(
        'INSERT INTO friendships (user_id, friend_id) VALUES ($1, $2) ON CONFLICT (user_id, friend_id) DO NOTHING',
        [friendship.user_id, friendship.friend_id]
      );
    }
    console.log('Friendships inserted successfully.');

  } catch (err) {
    console.error('Error seeding database:', err);
  } finally {
    await client.end();
    console.log('Database connection closed.');
  }
}

seedDatabase();
