CREATE TABLE IF NOT EXISTS users (
    user_id UUID PRIMARY KEY,
    player_tag VARCHAR(100) UNIQUE NOT NULL,
    username VARCHAR(255) NOT NULL
);

CREATE TABLE IF NOT EXISTS friendships (
    user_id UUID,
    friend_id UUID,
    PRIMARY KEY (user_id, friend_id),
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
    FOREIGN KEY (friend_id) REFERENCES users(user_id) ON DELETE CASCADE
);
