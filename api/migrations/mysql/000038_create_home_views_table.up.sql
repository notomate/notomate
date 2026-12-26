-- The filter sets in a user's home sidebar, in order of position.
CREATE TABLE home_views (
    user_id VARCHAR(255) NOT NULL,
    id VARCHAR(64) NOT NULL,
    name VARCHAR(255) NOT NULL,
    filters TEXT NOT NULL,
    position INT NOT NULL,
    PRIMARY KEY (user_id, id),
    CONSTRAINT fk_home_views_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
