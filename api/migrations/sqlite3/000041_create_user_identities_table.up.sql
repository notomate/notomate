-- Accounts at other services (Google, GitHub, OpenID Connect) that sign a user in.
-- issuer and subject together name one such account, and are case sensitive.
CREATE TABLE `user_identities` (
    `id` text,
    `user_id` text NOT NULL,
    `provider` text NOT NULL,
    `issuer` text NOT NULL,
    `subject` text NOT NULL,
    `label` text NOT NULL DEFAULT '',
    `created_at` text NOT NULL,
    PRIMARY KEY (`id`),
    CONSTRAINT `uni_user_identities_subject` UNIQUE (`issuer`, `subject`),
    CONSTRAINT `fk_user_identities_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
);

CREATE INDEX `idx_user_identities_user_id` ON `user_identities` (`user_id`);
