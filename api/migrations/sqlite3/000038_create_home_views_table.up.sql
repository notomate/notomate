-- The filter sets in a user's home sidebar, in order of position.
CREATE TABLE `home_views` (
    `user_id` text NOT NULL,
    `id` text NOT NULL,
    `name` text NOT NULL,
    `filters` text NOT NULL,
    `position` integer NOT NULL,
    PRIMARY KEY (`user_id`, `id`),
    CONSTRAINT `fk_home_views_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
);
