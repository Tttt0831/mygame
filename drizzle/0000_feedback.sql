CREATE TABLE `feedback` (
  `id` text PRIMARY KEY NOT NULL,
  `author` text,
  `message` text NOT NULL,
  `created_at` integer DEFAULT (unixepoch()) NOT NULL
);
