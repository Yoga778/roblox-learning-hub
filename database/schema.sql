CREATE DATABASE IF NOT EXISTS roblox_learning_center
CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

USE roblox_learning_center;

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(50) NOT NULL UNIQUE,
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  display_name VARCHAR(100) NULL,
  role ENUM('admin','moderator','learner') NOT NULL DEFAULT 'learner',
  total_xp INT UNSIGNED NOT NULL DEFAULT 0,
  email_verified TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS pending_registrations (
  session_id VARCHAR(128) PRIMARY KEY,
  username VARCHAR(50) NOT NULL,
  email VARCHAR(255) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  display_name VARCHAR(100) NULL,
  otp_code VARCHAR(6) NOT NULL,
  expires_at DATETIME(3) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_pending_expires (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS modules (
  id INT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(100) NOT NULL,
  level ENUM('Pemula','Menengah','Lanjutan') NOT NULL,
  video_url VARCHAR(2048) NOT NULL,
  description VARCHAR(300) NOT NULL,
  created_by INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_modules_creator FOREIGN KEY (created_by)
    REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_module_progress (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  module_id INT NOT NULL,
  watched_seconds INT UNSIGNED NOT NULL DEFAULT 0,
  video_duration_seconds INT UNSIGNED NOT NULL DEFAULT 0,
  progress_percentage TINYINT UNSIGNED NOT NULL DEFAULT 0,
  status ENUM('not_started','in_progress','completed') NOT NULL DEFAULT 'not_started',
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  completed_at TIMESTAMP NULL DEFAULT NULL,
  UNIQUE KEY uq_user_module (user_id, module_id),
  CONSTRAINT fk_progress_user FOREIGN KEY (user_id)
    REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_progress_module FOREIGN KEY (module_id)
    REFERENCES modules(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- Forum tables (also created and migrated automatically by backend/server.js)
CREATE TABLE IF NOT EXISTS forum_topics (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  owner_id INT NULL,
  author_id INT NULL,
  author_username VARCHAR(50) NOT NULL,
  author_name VARCHAR(100) NOT NULL,
  author_avatar VARCHAR(255) NULL,
  category VARCHAR(40) NOT NULL,
  title VARCHAR(100) NOT NULL,
  body TEXT NOT NULL,
  image_data LONGTEXT NULL,
  legacy_likes INT UNSIGNED NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_forum_topics_created (created_at),
  CONSTRAINT fk_forum_topic_author FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS forum_comments (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  topic_id BIGINT NOT NULL,
  author_id INT NULL,
  author_username VARCHAR(50) NOT NULL,
  author_name VARCHAR(100) NOT NULL,
  author_avatar VARCHAR(255) NULL,
  parent_id BIGINT NULL,
  body TEXT NOT NULL,
  legacy_likes INT UNSIGNED NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_forum_comments_topic (topic_id, created_at),
  CONSTRAINT fk_forum_comment_topic FOREIGN KEY (topic_id) REFERENCES forum_topics(id) ON DELETE CASCADE,
  CONSTRAINT fk_forum_comment_author FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_forum_comment_parent FOREIGN KEY (parent_id) REFERENCES forum_comments(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Badges, Challenges, XP & Leaderboard tables (also migrated automatically by backend/server.js)
CREATE TABLE IF NOT EXISTS badges (
  id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  description VARCHAR(255) NOT NULL,
  rarity VARCHAR(40) NOT NULL DEFAULT 'Umum',
  icon_url VARCHAR(255) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_badges (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  badge_id VARCHAR(64) NOT NULL,
  source_type ENUM('challenge','module','system') NOT NULL DEFAULT 'challenge',
  source_id VARCHAR(64) NULL,
  awarded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_user_badge (user_id, badge_id),
  INDEX idx_user_badges_user (user_id),
  CONSTRAINT fk_user_badges_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_user_badges_badge FOREIGN KEY (badge_id) REFERENCES badges(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS challenges (
  id INT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(100) NOT NULL,
  level ENUM('Pemula','Menengah','Lanjutan') NOT NULL DEFAULT 'Pemula',
  category VARCHAR(60) NOT NULL DEFAULT 'Lainnya',
  description VARCHAR(300) NOT NULL,
  instructions TEXT NOT NULL,
  script_location VARCHAR(100) NOT NULL DEFAULT 'ServerScriptService / NPC',
  starter_code TEXT NOT NULL,
  criteria_json LONGTEXT NOT NULL,
  test_notes TEXT NULL,
  thumbnail_data LONGTEXT NULL,
  reward_xp INT UNSIGNED NOT NULL DEFAULT 100,
  reward_badge_id VARCHAR(64) NULL,
  max_attempts INT UNSIGNED NOT NULL DEFAULT 0,
  deadline DATETIME NULL DEFAULT NULL,
  status ENUM('draft','published','ended') NOT NULL DEFAULT 'published',
  mentor_id INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_challenges_status_deadline (status, deadline),
  INDEX idx_challenges_mentor (mentor_id),
  CONSTRAINT fk_challenges_badge FOREIGN KEY (reward_badge_id) REFERENCES badges(id) ON DELETE SET NULL,
  CONSTRAINT fk_challenges_mentor FOREIGN KEY (mentor_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_challenge_progress (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  challenge_id INT NOT NULL,
  status ENUM('in_progress','completed') NOT NULL DEFAULT 'in_progress',
  attempts_count INT UNSIGNED NOT NULL DEFAULT 0,
  submitted_code LONGTEXT NULL,
  xp_awarded INT UNSIGNED NOT NULL DEFAULT 0,
  badge_awarded_id VARCHAR(64) NULL,
  started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  completed_at TIMESTAMP NULL DEFAULT NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_user_challenge (user_id, challenge_id),
  INDEX idx_ucp_challenge (challenge_id),
  CONSTRAINT fk_ucp_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_ucp_challenge FOREIGN KEY (challenge_id) REFERENCES challenges(id) ON DELETE CASCADE,
  CONSTRAINT fk_ucp_badge FOREIGN KEY (badge_awarded_id) REFERENCES badges(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_xp_logs (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  source_type ENUM('challenge','module','bonus') NOT NULL,
  source_id VARCHAR(64) NOT NULL,
  xp_amount INT UNSIGNED NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_xp_source (user_id, source_type, source_id),
  INDEX idx_xp_user (user_id),
  CONSTRAINT fk_xp_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
