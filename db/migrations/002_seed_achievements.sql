-- 002 预置成就目录

INSERT IGNORE INTO achievements (code, title_key, description_key, icon, sort_order) VALUES
  ('first-clear', 'achievement.firstClear.title', 'achievement.firstClear.desc', 'star', 1),
  ('no-undo', 'achievement.noUndo.title', 'achievement.noUndo.desc', 'undo', 2),
  ('quick-clear', 'achievement.quickClear.title', 'achievement.quickClear.desc', 'clock', 3),
  ('window-master', 'achievement.windowMaster.title', 'achievement.windowMaster.desc', 'window', 4),
  ('all-clear', 'achievement.allClear.title', 'achievement.allClear.desc', 'crown', 5);
