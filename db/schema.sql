-- 《窗口之外》数据库初始化脚本
-- 目标环境：WSL2 Ubuntu + MySQL 8.4，字符集 utf8mb4
-- 使用方法：mysql -h127.0.0.1 -P3306 -umysqlAdmin -p < db/schema.sql

CREATE DATABASE IF NOT EXISTS window_outside
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_0900_ai_ci;

USE window_outside;

-- 1. 迁移版本管理
CREATE TABLE IF NOT EXISTS schema_migrations (
  version     VARCHAR(32)  NOT NULL COMMENT '迁移版本号',
  description VARCHAR(255) NOT NULL COMMENT '迁移说明',
  applied_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '执行时间',
  PRIMARY KEY (version)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci
  COMMENT = '数据库迁移版本';

-- 2. 本地玩家档案
CREATE TABLE IF NOT EXISTS players (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '档案 ID',
  nickname       VARCHAR(64)     NOT NULL COMMENT '档案昵称',
  is_active      TINYINT(1)      NOT NULL DEFAULT 1 COMMENT '是否为当前选中档案',
  created_at     DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  last_played_at DATETIME        NULL COMMENT '最近游玩时间',
  PRIMARY KEY (id),
  UNIQUE KEY uk_players_nickname (nickname)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci
  COMMENT = '本地玩家档案';

-- 3. 关卡配置
CREATE TABLE IF NOT EXISTS levels (
  id          INT UNSIGNED      NOT NULL AUTO_INCREMENT COMMENT '关卡 ID',
  slug        VARCHAR(64)       NOT NULL COMMENT '关卡唯一标识，如 level-01',
  title_key   VARCHAR(128)      NOT NULL COMMENT '关卡名多语言 key',
  sort_order  SMALLINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '关卡顺序',
  is_daily    TINYINT(1)        NOT NULL DEFAULT 0 COMMENT '是否可用于每日挑战',
  config_json JSON              NOT NULL COMMENT '窗口初始布局、房间地图、门洞、机关、出口',
  created_at  DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  updated_at  DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (id),
  UNIQUE KEY uk_levels_slug (slug),
  KEY idx_levels_sort (sort_order)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci
  COMMENT = '关卡配置';

-- 4. 每档案每关进度与最佳成绩
CREATE TABLE IF NOT EXISTS level_progress (
  player_id         BIGINT UNSIGNED NOT NULL COMMENT '档案 ID',
  level_id          INT UNSIGNED    NOT NULL COMMENT '关卡 ID',
  completed         TINYINT(1)      NOT NULL DEFAULT 0 COMMENT '是否通关',
  best_time_ms      INT UNSIGNED    NULL COMMENT '最佳用时（毫秒）',
  best_steps        INT UNSIGNED    NULL COMMENT '最少步数',
  best_window_moves INT UNSIGNED    NULL COMMENT '最少窗口移动次数',
  completed_at      DATETIME        NULL COMMENT '首次通关时间',
  updated_at        DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (player_id, level_id),
  KEY idx_level_progress_level (level_id),
  CONSTRAINT fk_progress_player FOREIGN KEY (player_id) REFERENCES players (id) ON DELETE CASCADE,
  CONSTRAINT fk_progress_level  FOREIGN KEY (level_id)  REFERENCES levels (id)  ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci
  COMMENT = '关卡进度与最佳成绩';

-- 5. 每局结算记录
CREATE TABLE IF NOT EXISTS run_history (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '记录 ID',
  player_id    BIGINT UNSIGNED NOT NULL COMMENT '档案 ID',
  level_id     INT UNSIGNED    NOT NULL COMMENT '关卡 ID',
  time_ms      INT UNSIGNED    NOT NULL DEFAULT 0 COMMENT '本局用时（毫秒）',
  steps        INT UNSIGNED    NOT NULL DEFAULT 0 COMMENT '本局步数',
  window_moves INT UNSIGNED    NOT NULL DEFAULT 0 COMMENT '本局窗口移动次数',
  result       ENUM('completed', 'failed', 'abandoned') NOT NULL COMMENT '本局结果',
  created_at   DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '结算时间',
  PRIMARY KEY (id),
  KEY idx_run_player_time (player_id, created_at),
  KEY idx_run_level (level_id),
  CONSTRAINT fk_run_player FOREIGN KEY (player_id) REFERENCES players (id) ON DELETE CASCADE,
  CONSTRAINT fk_run_level  FOREIGN KEY (level_id)  REFERENCES levels (id)  ON DELETE RESTRICT
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci
  COMMENT = '每局结算记录';

-- 6. 成就目录
CREATE TABLE IF NOT EXISTS achievements (
  id              INT UNSIGNED      NOT NULL AUTO_INCREMENT COMMENT '成就 ID',
  code            VARCHAR(64)       NOT NULL COMMENT '成就唯一编码',
  title_key       VARCHAR(128)      NOT NULL COMMENT '成就名多语言 key',
  description_key VARCHAR(128)      NOT NULL COMMENT '成就描述多语言 key',
  icon            VARCHAR(64)       NULL COMMENT '图标名',
  sort_order      SMALLINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '排序',
  PRIMARY KEY (id),
  UNIQUE KEY uk_achievements_code (code)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci
  COMMENT = '成就目录';

-- 7. 玩家成就解锁记录
CREATE TABLE IF NOT EXISTS player_achievements (
  player_id      BIGINT UNSIGNED NOT NULL COMMENT '档案 ID',
  achievement_id INT UNSIGNED    NOT NULL COMMENT '成就 ID',
  unlocked_at    DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '解锁时间',
  PRIMARY KEY (player_id, achievement_id),
  KEY idx_player_achievements_achievement (achievement_id),
  CONSTRAINT fk_pa_player      FOREIGN KEY (player_id)      REFERENCES players (id)      ON DELETE CASCADE,
  CONSTRAINT fk_pa_achievement FOREIGN KEY (achievement_id) REFERENCES achievements (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci
  COMMENT = '玩家成就解锁记录';

-- 8. 设置项（语言、主题、音效等）
CREATE TABLE IF NOT EXISTS settings (
  player_id     BIGINT UNSIGNED NOT NULL COMMENT '档案 ID',
  setting_key   VARCHAR(64)     NOT NULL COMMENT '设置键，如 language/theme',
  setting_value VARCHAR(512)    NOT NULL COMMENT '设置值',
  updated_at    DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (player_id, setting_key),
  CONSTRAINT fk_settings_player FOREIGN KEY (player_id) REFERENCES players (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci
  COMMENT = '玩家设置';

-- 9. 每日挑战记录
CREATE TABLE IF NOT EXISTS daily_challenges (
  challenge_date DATE          NOT NULL COMMENT '挑战日期',
  seed           VARCHAR(128)  NOT NULL COMMENT '随机种子',
  level_id       INT UNSIGNED  NULL COMMENT '关联关卡 ID',
  created_at     DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '生成时间',
  PRIMARY KEY (challenge_date),
  KEY idx_daily_level (level_id),
  CONSTRAINT fk_daily_level FOREIGN KEY (level_id) REFERENCES levels (id) ON DELETE SET NULL
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci
  COMMENT = '每日挑战记录';

-- 10. 答题模式题库
CREATE TABLE IF NOT EXISTS quiz_questions (
  id           INT UNSIGNED      NOT NULL AUTO_INCREMENT COMMENT '题目 ID',
  code         VARCHAR(64)       NOT NULL COMMENT '题目唯一编码',
  category     VARCHAR(32)       NOT NULL DEFAULT 'computer' COMMENT '题目分类',
  difficulty   TINYINT UNSIGNED  NOT NULL DEFAULT 1 COMMENT '难度 1-3',
  prompt       VARCHAR(255)      NOT NULL COMMENT '题干',
  options_json JSON              NOT NULL COMMENT '选项数组（字符串 JSON）',
  answer_index TINYINT UNSIGNED  NOT NULL COMMENT '正确选项下标（从 0 开始）',
  explanation  VARCHAR(512)      NOT NULL DEFAULT '' COMMENT '答案解析',
  sort_order   SMALLINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '排序',
  created_at   DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  PRIMARY KEY (id),
  UNIQUE KEY uk_quiz_questions_code (code),
  KEY idx_quiz_questions_category (category, sort_order)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci
  COMMENT = '答题模式题库';

-- 11. 答题模式历史记录
CREATE TABLE IF NOT EXISTS quiz_attempts (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '答题记录 ID',
  player_id       BIGINT UNSIGNED NOT NULL COMMENT '档案 ID',
  category        VARCHAR(32)     NOT NULL DEFAULT 'mixed' COMMENT '本局所选分类',
  total_questions INT UNSIGNED    NOT NULL DEFAULT 0 COMMENT '题目总数',
  correct_count   INT UNSIGNED    NOT NULL DEFAULT 0 COMMENT '答对题数',
  score           INT UNSIGNED    NOT NULL DEFAULT 0 COMMENT '本局得分',
  max_streak      INT UNSIGNED    NOT NULL DEFAULT 0 COMMENT '最高连击',
  duration_ms     INT UNSIGNED    NOT NULL DEFAULT 0 COMMENT '本局用时（毫秒）',
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '完成时间',
  PRIMARY KEY (id),
  KEY idx_quiz_attempts_player (player_id, created_at),
  KEY idx_quiz_attempts_score (player_id, score),
  CONSTRAINT fk_quiz_attempts_player FOREIGN KEY (player_id) REFERENCES players (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci
  COMMENT = '答题模式历史记录';

-- 记录初始迁移版本（与 db/migrations 文件名一致）
INSERT IGNORE INTO schema_migrations (version, description)
VALUES ('001_init', '初始化窗口之外核心业务表');
