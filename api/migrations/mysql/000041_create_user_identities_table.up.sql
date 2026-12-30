-- Accounts at other services (Google, GitHub, OpenID Connect) that sign a user in.
-- issuer and subject together name one such account, and are case sensitive.
CREATE TABLE user_identities (
    id VARCHAR(255),
    user_id VARCHAR(255) NOT NULL,
    provider VARCHAR(32) NOT NULL,
    issuer VARCHAR(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
    subject VARCHAR(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
    label VARCHAR(255) NOT NULL DEFAULT '',
    created_at VARCHAR(64) NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT uni_user_identities_subject UNIQUE (issuer, subject),
    CONSTRAINT fk_user_identities_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE INDEX idx_user_identities_user_id ON user_identities (user_id);
