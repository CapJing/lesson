-- 003 答题模式：题库、答题记录与答题成就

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

CREATE TABLE IF NOT EXISTS quiz_attempts (
  id              BIGINT UNSIGNED  NOT NULL AUTO_INCREMENT COMMENT '答题记录 ID',
  player_id       BIGINT UNSIGNED  NOT NULL COMMENT '档案 ID',
  category        VARCHAR(32)      NOT NULL DEFAULT 'mixed' COMMENT '本局所选分类',
  total_questions INT UNSIGNED     NOT NULL DEFAULT 0 COMMENT '题目总数',
  correct_count   INT UNSIGNED     NOT NULL DEFAULT 0 COMMENT '答对题数',
  score           INT UNSIGNED     NOT NULL DEFAULT 0 COMMENT '本局得分',
  max_streak      INT UNSIGNED     NOT NULL DEFAULT 0 COMMENT '最高连击',
  duration_ms     INT UNSIGNED     NOT NULL DEFAULT 0 COMMENT '本局用时（毫秒）',
  created_at      DATETIME         NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '完成时间',
  PRIMARY KEY (id),
  KEY idx_quiz_attempts_player (player_id, created_at),
  KEY idx_quiz_attempts_score (player_id, score),
  CONSTRAINT fk_quiz_attempts_player FOREIGN KEY (player_id) REFERENCES players (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci
  COMMENT = '答题模式历史记录';

INSERT IGNORE INTO achievements (code, title_key, description_key, icon, sort_order) VALUES
  ('quiz-ace', 'achievement.quizAce.title', 'achievement.quizAce.desc', 'quiz', 6);
