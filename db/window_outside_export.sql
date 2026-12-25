-- MySQL dump 10.13  Distrib 8.4.13, for Linux (x86_64)
--
-- Host: 127.0.0.1    Database: window_outside
-- ------------------------------------------------------
-- Server version	8.4.13-0ubuntu0.26.04.2

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Current Database: `window_outside`
--

CREATE DATABASE /*!32312 IF NOT EXISTS*/ `window_outside` /*!40100 DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci */ /*!80016 DEFAULT ENCRYPTION='N' */;

USE `window_outside`;

--
-- Table structure for table `achievements`
--

DROP TABLE IF EXISTS `achievements`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `achievements` (
  `id` int unsigned NOT NULL AUTO_INCREMENT COMMENT '成就 ID',
  `code` varchar(64) NOT NULL COMMENT '成就唯一编码',
  `title_key` varchar(128) NOT NULL COMMENT '成就名多语言 key',
  `description_key` varchar(128) NOT NULL COMMENT '成就描述多语言 key',
  `icon` varchar(64) DEFAULT NULL COMMENT '图标名',
  `sort_order` smallint unsigned NOT NULL DEFAULT '0' COMMENT '排序',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_achievements_code` (`code`)
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='成就目录';
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `achievements`
--

LOCK TABLES `achievements` WRITE;
/*!40000 ALTER TABLE `achievements` DISABLE KEYS */;
INSERT INTO `achievements` VALUES (1,'first-clear','achievement.firstClear.title','achievement.firstClear.desc','star',1),(2,'no-undo','achievement.noUndo.title','achievement.noUndo.desc','undo',2),(3,'quick-clear','achievement.quickClear.title','achievement.quickClear.desc','clock',3),(4,'window-master','achievement.windowMaster.title','achievement.windowMaster.desc','window',4),(5,'all-clear','achievement.allClear.title','achievement.allClear.desc','crown',5);
/*!40000 ALTER TABLE `achievements` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `daily_challenges`
--

DROP TABLE IF EXISTS `daily_challenges`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `daily_challenges` (
  `challenge_date` date NOT NULL COMMENT '挑战日期',
  `seed` varchar(128) NOT NULL COMMENT '随机种子',
  `level_id` int unsigned DEFAULT NULL COMMENT '关联关卡 ID',
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '生成时间',
  PRIMARY KEY (`challenge_date`),
  KEY `idx_daily_level` (`level_id`),
  CONSTRAINT `fk_daily_level` FOREIGN KEY (`level_id`) REFERENCES `levels` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='每日挑战记录';
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `daily_challenges`
--

LOCK TABLES `daily_challenges` WRITE;
/*!40000 ALTER TABLE `daily_challenges` DISABLE KEYS */;
INSERT INTO `daily_challenges` VALUES ('2026-12-23','daily:2026-12-23:level-09',10,'2026-12-23 10:36:00'),('2026-12-24','daily:2026-12-24:level-10',11,'2026-12-24 13:53:38'),('2026-12-25','daily:2026-12-25:level-11',12,'2026-12-25 08:57:13');
/*!40000 ALTER TABLE `daily_challenges` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `level_progress`
--

DROP TABLE IF EXISTS `level_progress`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `level_progress` (
  `player_id` bigint unsigned NOT NULL COMMENT '档案 ID',
  `level_id` int unsigned NOT NULL COMMENT '关卡 ID',
  `completed` tinyint(1) NOT NULL DEFAULT '0' COMMENT '是否通关',
  `best_time_ms` int unsigned DEFAULT NULL COMMENT '最佳用时（毫秒）',
  `best_steps` int unsigned DEFAULT NULL COMMENT '最少步数',
  `best_window_moves` int unsigned DEFAULT NULL COMMENT '最少窗口移动次数',
  `completed_at` datetime DEFAULT NULL COMMENT '首次通关时间',
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`player_id`,`level_id`),
  KEY `idx_level_progress_level` (`level_id`),
  CONSTRAINT `fk_progress_level` FOREIGN KEY (`level_id`) REFERENCES `levels` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_progress_player` FOREIGN KEY (`player_id`) REFERENCES `players` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='关卡进度与最佳成绩';
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `level_progress`
--

LOCK TABLES `level_progress` WRITE;
/*!40000 ALTER TABLE `level_progress` DISABLE KEYS */;
INSERT INTO `level_progress` VALUES (2,1,1,2950,0,0,'2026-12-23 10:44:34','2026-12-23 10:57:54'),(2,3,1,2533,1,0,'2026-12-23 10:44:53','2026-12-24 15:24:15'),(2,4,1,6867,1,1,'2026-12-23 10:45:04','2026-12-24 15:24:38'),(2,5,1,8217,2,2,'2026-12-23 10:45:15','2026-12-23 10:45:15'),(2,6,1,7367,1,1,'2026-12-23 10:45:35','2026-12-23 10:45:35'),(2,7,1,8283,1,1,'2026-12-23 10:45:46','2026-12-23 10:57:06'),(2,8,1,11517,2,4,'2026-12-23 10:46:00','2026-12-23 10:46:00'),(2,9,1,4017,2,0,'2026-12-23 10:46:07','2026-12-23 10:46:07'),(2,10,1,7617,2,1,'2026-12-23 10:46:17','2026-12-23 10:46:17'),(2,11,1,7133,3,1,'2026-12-23 10:46:31','2026-12-24 15:03:35'),(2,12,1,17767,3,3,'2026-12-23 10:46:51','2026-12-23 10:46:51'),(2,13,1,24433,8,5,'2026-12-23 10:47:19','2026-12-23 10:47:19');
/*!40000 ALTER TABLE `level_progress` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `levels`
--

DROP TABLE IF EXISTS `levels`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `levels` (
  `id` int unsigned NOT NULL AUTO_INCREMENT COMMENT '关卡 ID',
  `slug` varchar(64) NOT NULL COMMENT '关卡唯一标识，如 level-01',
  `title_key` varchar(128) NOT NULL COMMENT '关卡名多语言 key',
  `sort_order` smallint unsigned NOT NULL DEFAULT '0' COMMENT '关卡顺序',
  `is_daily` tinyint(1) NOT NULL DEFAULT '0' COMMENT '是否可用于每日挑战',
  `config_json` json NOT NULL COMMENT '窗口初始布局、房间地图、门洞、机关、出口',
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_levels_slug` (`slug`),
  KEY `idx_levels_sort` (`sort_order`)
) ENGINE=InnoDB AUTO_INCREMENT=278 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='关卡配置';
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `levels`
--

LOCK TABLES `levels` WRITE;
/*!40000 ALTER TABLE `levels` DISABLE KEYS */;
INSERT INTO `levels` VALUES (1,'level-01','level.1.title',1,1,'{\"slug\": \"level-01\", \"rooms\": [{\"id\": \"r-a\", \"exit\": {\"x\": 268, \"y\": 172, \"width\": 30, \"height\": 44}, \"keys\": [], \"doors\": [], \"width\": 320, \"height\": 240, \"spikes\": [], \"buttons\": [], \"platforms\": [{\"x\": 0, \"y\": 216, \"kind\": \"ground\", \"width\": 320, \"height\": 24}]}], \"spawn\": {\"x\": 24, \"y\": 190}, \"titleKey\": \"level.1.title\", \"tolerance\": 10, \"startRoomId\": \"r-a\", \"initialWindows\": [{\"x\": 0, \"y\": 0, \"roomId\": \"r-a\"}]}','2026-12-18 09:31:40','2026-12-18 09:31:40'),(3,'level-02','level.2.title',2,1,'{\"slug\": \"level-02\", \"rooms\": [{\"id\": \"r-a\", \"exit\": {\"x\": 268, \"y\": 172, \"width\": 30, \"height\": 44}, \"keys\": [], \"doors\": [], \"width\": 320, \"height\": 240, \"spikes\": [{\"x\": 190, \"y\": 204, \"id\": \"s1\", \"width\": 36, \"height\": 12}], \"buttons\": [], \"platforms\": [{\"x\": 0, \"y\": 216, \"kind\": \"ground\", \"width\": 320, \"height\": 24}]}], \"spawn\": {\"x\": 24, \"y\": 190}, \"titleKey\": \"level.2.title\", \"tolerance\": 10, \"startRoomId\": \"r-a\", \"initialWindows\": [{\"x\": 0, \"y\": 0, \"roomId\": \"r-a\"}]}','2026-12-18 09:31:53','2026-12-18 09:31:53'),(4,'level-03','level.3.title',3,1,'{\"slug\": \"level-03\", \"rooms\": [{\"id\": \"r-a\", \"keys\": [], \"doors\": [{\"y\": 152, \"id\": \"a-right\", \"side\": \"right\", \"height\": 64}], \"width\": 320, \"height\": 240, \"spikes\": [], \"buttons\": [], \"platforms\": [{\"x\": 0, \"y\": 216, \"kind\": \"ground\", \"width\": 320, \"height\": 24}]}, {\"id\": \"r-b\", \"exit\": {\"x\": 266, \"y\": 172, \"width\": 30, \"height\": 44}, \"keys\": [], \"doors\": [{\"y\": 152, \"id\": \"b-left\", \"side\": \"left\", \"height\": 64}], \"width\": 320, \"height\": 240, \"spikes\": [], \"buttons\": [], \"platforms\": [{\"x\": 0, \"y\": 216, \"kind\": \"ground\", \"width\": 320, \"height\": 24}]}], \"spawn\": {\"x\": 24, \"y\": 190}, \"titleKey\": \"level.3.title\", \"tolerance\": 10, \"startRoomId\": \"r-a\", \"initialWindows\": [{\"x\": 0, \"y\": 0, \"roomId\": \"r-a\"}, {\"x\": 352, \"y\": 14, \"roomId\": \"r-b\"}]}','2026-12-18 09:31:54','2026-12-18 09:31:54'),(5,'level-04','level.4.title',4,1,'{\"slug\": \"level-04\", \"rooms\": [{\"id\": \"r-a\", \"keys\": [], \"doors\": [{\"y\": 88, \"id\": \"a-right\", \"side\": \"right\", \"height\": 64}], \"width\": 320, \"height\": 240, \"spikes\": [], \"buttons\": [], \"platforms\": [{\"x\": 0, \"y\": 216, \"kind\": \"ground\", \"width\": 320, \"height\": 24}, {\"x\": 180, \"y\": 150, \"kind\": \"platform\", \"width\": 140, \"height\": 16}]}, {\"id\": \"r-b\", \"exit\": {\"x\": 266, \"y\": 172, \"width\": 30, \"height\": 44}, \"keys\": [], \"doors\": [{\"y\": 152, \"id\": \"b-left\", \"side\": \"left\", \"height\": 64}], \"width\": 320, \"height\": 240, \"spikes\": [], \"buttons\": [], \"platforms\": [{\"x\": 0, \"y\": 216, \"kind\": \"ground\", \"width\": 320, \"height\": 24}]}], \"spawn\": {\"x\": 24, \"y\": 190}, \"titleKey\": \"level.4.title\", \"tolerance\": 10, \"startRoomId\": \"r-a\", \"initialWindows\": [{\"x\": 0, \"y\": 0, \"roomId\": \"r-a\"}, {\"x\": 346, \"y\": -50, \"roomId\": \"r-b\"}]}','2026-12-18 09:31:54','2026-12-18 09:31:54'),(6,'level-05','level.5.title',5,1,'{\"slug\": \"level-05\", \"rooms\": [{\"id\": \"r-a\", \"keys\": [{\"x\": 150, \"y\": 186, \"id\": \"k1\", \"width\": 18, \"height\": 18}], \"doors\": [{\"y\": 152, \"id\": \"a-right\", \"side\": \"right\", \"height\": 64}], \"width\": 320, \"height\": 240, \"spikes\": [], \"buttons\": [], \"platforms\": [{\"x\": 0, \"y\": 216, \"kind\": \"ground\", \"width\": 320, \"height\": 24}]}, {\"id\": \"r-b\", \"exit\": {\"x\": 266, \"y\": 172, \"width\": 30, \"height\": 44}, \"keys\": [], \"doors\": [{\"y\": 152, \"id\": \"b-left\", \"side\": \"left\", \"height\": 64}], \"width\": 320, \"height\": 240, \"spikes\": [], \"buttons\": [], \"platforms\": [{\"x\": 0, \"y\": 216, \"kind\": \"ground\", \"width\": 320, \"height\": 24}]}], \"spawn\": {\"x\": 24, \"y\": 190}, \"titleKey\": \"level.5.title\", \"tolerance\": 10, \"startRoomId\": \"r-a\", \"initialWindows\": [{\"x\": 0, \"y\": 0, \"roomId\": \"r-a\"}, {\"x\": 340, \"y\": 12, \"roomId\": \"r-b\"}]}','2026-12-18 09:31:55','2026-12-18 09:31:55'),(7,'level-06','level.6.title',6,1,'{\"slug\": \"level-06\", \"rooms\": [{\"id\": \"r-a\", \"keys\": [], \"doors\": [{\"y\": 152, \"id\": \"a-right\", \"side\": \"right\", \"height\": 64, \"locked\": true}], \"width\": 320, \"height\": 240, \"spikes\": [], \"buttons\": [{\"x\": 140, \"y\": 204, \"id\": \"btn-a\", \"width\": 34, \"height\": 12, \"targetDoorId\": \"a-right\"}], \"platforms\": [{\"x\": 0, \"y\": 216, \"kind\": \"ground\", \"width\": 320, \"height\": 24}]}, {\"id\": \"r-b\", \"exit\": {\"x\": 266, \"y\": 172, \"width\": 30, \"height\": 44}, \"keys\": [], \"doors\": [{\"y\": 152, \"id\": \"b-left\", \"side\": \"left\", \"height\": 64}], \"width\": 320, \"height\": 240, \"spikes\": [], \"buttons\": [], \"platforms\": [{\"x\": 0, \"y\": 216, \"kind\": \"ground\", \"width\": 320, \"height\": 24}]}], \"spawn\": {\"x\": 24, \"y\": 190}, \"titleKey\": \"level.6.title\", \"tolerance\": 10, \"startRoomId\": \"r-a\", \"initialWindows\": [{\"x\": 0, \"y\": 0, \"roomId\": \"r-a\"}, {\"x\": 342, \"y\": 14, \"roomId\": \"r-b\"}]}','2026-12-18 09:31:56','2026-12-18 09:31:56'),(8,'level-07','level.7.title',7,1,'{\"slug\": \"level-07\", \"rooms\": [{\"id\": \"r-a\", \"keys\": [], \"doors\": [{\"y\": 152, \"id\": \"a-right\", \"side\": \"right\", \"height\": 64}], \"width\": 320, \"height\": 240, \"spikes\": [], \"buttons\": [], \"platforms\": [{\"x\": 0, \"y\": 216, \"kind\": \"ground\", \"width\": 320, \"height\": 24}]}, {\"id\": \"r-b\", \"keys\": [{\"x\": 150, \"y\": 186, \"id\": \"k-mid\", \"width\": 18, \"height\": 18}], \"doors\": [{\"y\": 152, \"id\": \"b-left\", \"side\": \"left\", \"height\": 64}, {\"y\": 152, \"id\": \"b-right\", \"side\": \"right\", \"height\": 64}], \"width\": 320, \"height\": 240, \"spikes\": [], \"buttons\": [], \"platforms\": [{\"x\": 0, \"y\": 216, \"kind\": \"ground\", \"width\": 320, \"height\": 24}]}, {\"id\": \"r-c\", \"exit\": {\"x\": 266, \"y\": 172, \"width\": 30, \"height\": 44}, \"keys\": [], \"doors\": [{\"y\": 152, \"id\": \"c-left\", \"side\": \"left\", \"height\": 64}], \"width\": 320, \"height\": 240, \"spikes\": [], \"buttons\": [], \"platforms\": [{\"x\": 0, \"y\": 216, \"kind\": \"ground\", \"width\": 320, \"height\": 24}]}], \"spawn\": {\"x\": 24, \"y\": 190}, \"titleKey\": \"level.7.title\", \"tolerance\": 10, \"startRoomId\": \"r-a\", \"initialWindows\": [{\"x\": 0, \"y\": 0, \"roomId\": \"r-a\"}, {\"x\": 342, \"y\": 10, \"roomId\": \"r-b\"}, {\"x\": 656, \"y\": -14, \"roomId\": \"r-c\"}]}','2026-12-18 09:31:56','2026-12-23 10:24:28'),(9,'level-08','level.8.title',8,1,'{\"slug\": \"level-08\", \"rooms\": [{\"id\": \"r-a\", \"exit\": {\"x\": 270, \"y\": 116, \"width\": 30, \"height\": 44}, \"keys\": [], \"doors\": [], \"width\": 320, \"height\": 240, \"spikes\": [{\"x\": 140, \"y\": 204, \"id\": \"s1\", \"width\": 36, \"height\": 12}], \"buttons\": [], \"platforms\": [{\"x\": 0, \"y\": 216, \"kind\": \"ground\", \"width\": 320, \"height\": 24}, {\"x\": 260, \"y\": 160, \"kind\": \"platform\", \"width\": 60, \"height\": 16}]}], \"spawn\": {\"x\": 24, \"y\": 190}, \"titleKey\": \"level.8.title\", \"tolerance\": 10, \"startRoomId\": \"r-a\", \"initialWindows\": [{\"x\": 0, \"y\": 0, \"roomId\": \"r-a\"}]}','2026-12-18 09:31:57','2026-12-18 09:31:57'),(10,'level-09','level.9.title',9,1,'{\"slug\": \"level-09\", \"rooms\": [{\"id\": \"r-a\", \"keys\": [{\"x\": 230, \"y\": 122, \"id\": \"k1\", \"width\": 18, \"height\": 18}], \"doors\": [{\"y\": 88, \"id\": \"a-right\", \"side\": \"right\", \"height\": 64}], \"width\": 320, \"height\": 240, \"spikes\": [], \"buttons\": [], \"platforms\": [{\"x\": 0, \"y\": 216, \"kind\": \"ground\", \"width\": 320, \"height\": 24}, {\"x\": 170, \"y\": 150, \"kind\": \"platform\", \"width\": 150, \"height\": 16}]}, {\"id\": \"r-b\", \"exit\": {\"x\": 266, \"y\": 172, \"width\": 30, \"height\": 44}, \"keys\": [], \"doors\": [{\"y\": 152, \"id\": \"b-left\", \"side\": \"left\", \"height\": 64}], \"width\": 320, \"height\": 240, \"spikes\": [], \"buttons\": [], \"platforms\": [{\"x\": 0, \"y\": 216, \"kind\": \"ground\", \"width\": 320, \"height\": 24}]}], \"spawn\": {\"x\": 24, \"y\": 190}, \"titleKey\": \"level.9.title\", \"tolerance\": 10, \"startRoomId\": \"r-a\", \"initialWindows\": [{\"x\": 0, \"y\": 0, \"roomId\": \"r-a\"}, {\"x\": 350, \"y\": -52, \"roomId\": \"r-b\"}]}','2026-12-18 09:31:57','2026-12-18 09:31:57'),(11,'level-10','level.10.title',10,1,'{\"slug\": \"level-10\", \"rooms\": [{\"id\": \"r-a\", \"keys\": [{\"x\": 250, \"y\": 186, \"id\": \"k1\", \"width\": 18, \"height\": 18}], \"doors\": [{\"y\": 152, \"id\": \"a-right\", \"side\": \"right\", \"height\": 64}], \"width\": 320, \"height\": 240, \"spikes\": [{\"x\": 150, \"y\": 204, \"id\": \"s1\", \"width\": 32, \"height\": 12}], \"buttons\": [], \"platforms\": [{\"x\": 0, \"y\": 216, \"kind\": \"ground\", \"width\": 320, \"height\": 24}]}, {\"id\": \"r-b\", \"exit\": {\"x\": 274, \"y\": 172, \"width\": 30, \"height\": 44}, \"keys\": [{\"x\": 230, \"y\": 186, \"id\": \"k2\", \"width\": 18, \"height\": 18}], \"doors\": [{\"y\": 152, \"id\": \"b-left\", \"side\": \"left\", \"height\": 64}], \"width\": 320, \"height\": 240, \"spikes\": [{\"x\": 130, \"y\": 204, \"id\": \"s2\", \"width\": 32, \"height\": 12}], \"buttons\": [], \"platforms\": [{\"x\": 0, \"y\": 216, \"kind\": \"ground\", \"width\": 320, \"height\": 24}]}], \"spawn\": {\"x\": 24, \"y\": 190}, \"titleKey\": \"level.10.title\", \"tolerance\": 10, \"startRoomId\": \"r-a\", \"initialWindows\": [{\"x\": 0, \"y\": 0, \"roomId\": \"r-a\"}, {\"x\": 346, \"y\": 12, \"roomId\": \"r-b\"}]}','2026-12-18 09:31:58','2026-12-18 09:31:58'),(12,'level-11','level.11.title',11,1,'{\"slug\": \"level-11\", \"rooms\": [{\"id\": \"r-a\", \"keys\": [], \"doors\": [{\"y\": 152, \"id\": \"a-right\", \"side\": \"right\", \"height\": 64}], \"width\": 320, \"height\": 240, \"spikes\": [], \"buttons\": [], \"platforms\": [{\"x\": 0, \"y\": 216, \"kind\": \"ground\", \"width\": 320, \"height\": 24}]}, {\"id\": \"r-b\", \"keys\": [{\"x\": 60, \"y\": 122, \"id\": \"k1\", \"width\": 18, \"height\": 18}], \"doors\": [{\"y\": 88, \"id\": \"b-left\", \"side\": \"left\", \"height\": 64}, {\"y\": 88, \"id\": \"b-right\", \"side\": \"right\", \"height\": 64}], \"width\": 320, \"height\": 240, \"spikes\": [], \"buttons\": [], \"platforms\": [{\"x\": 0, \"y\": 216, \"kind\": \"ground\", \"width\": 320, \"height\": 24}, {\"x\": 0, \"y\": 150, \"kind\": \"platform\", \"width\": 100, \"height\": 16}, {\"x\": 220, \"y\": 150, \"kind\": \"platform\", \"width\": 100, \"height\": 16}]}, {\"id\": \"r-c\", \"exit\": {\"x\": 266, \"y\": 172, \"width\": 30, \"height\": 44}, \"keys\": [], \"doors\": [{\"y\": 152, \"id\": \"c-left\", \"side\": \"left\", \"height\": 64}], \"width\": 320, \"height\": 240, \"spikes\": [], \"buttons\": [], \"platforms\": [{\"x\": 0, \"y\": 216, \"kind\": \"ground\", \"width\": 320, \"height\": 24}]}], \"spawn\": {\"x\": 24, \"y\": 190}, \"titleKey\": \"level.11.title\", \"tolerance\": 10, \"startRoomId\": \"r-a\", \"initialWindows\": [{\"x\": 0, \"y\": 0, \"roomId\": \"r-a\"}, {\"x\": 344, \"y\": 40, \"roomId\": \"r-b\"}, {\"x\": 648, \"y\": 20, \"roomId\": \"r-c\"}]}','2026-12-18 09:31:59','2026-12-23 10:24:29'),(13,'level-12','level.12.title',12,1,'{\"slug\": \"level-12\", \"rooms\": [{\"id\": \"r-a\", \"keys\": [{\"x\": 236, \"y\": 186, \"id\": \"k1\", \"width\": 18, \"height\": 18}], \"doors\": [{\"y\": 152, \"id\": \"a-right\", \"side\": \"right\", \"height\": 64, \"locked\": true}], \"width\": 320, \"height\": 240, \"spikes\": [{\"x\": 140, \"y\": 204, \"id\": \"s1\", \"width\": 32, \"height\": 12}], \"buttons\": [{\"x\": 70, \"y\": 204, \"id\": \"btn-a\", \"width\": 34, \"height\": 12, \"targetDoorId\": \"a-right\"}], \"platforms\": [{\"x\": 0, \"y\": 216, \"kind\": \"ground\", \"width\": 320, \"height\": 24}]}, {\"id\": \"r-b\", \"keys\": [{\"x\": 230, \"y\": 122, \"id\": \"k2\", \"width\": 18, \"height\": 18}], \"doors\": [{\"y\": 152, \"id\": \"b-left\", \"side\": \"left\", \"height\": 64}, {\"y\": 88, \"id\": \"b-right\", \"side\": \"right\", \"height\": 64}], \"width\": 320, \"height\": 240, \"spikes\": [], \"buttons\": [], \"platforms\": [{\"x\": 0, \"y\": 216, \"kind\": \"ground\", \"width\": 320, \"height\": 24}, {\"x\": 180, \"y\": 150, \"kind\": \"platform\", \"width\": 140, \"height\": 16}]}, {\"id\": \"r-c\", \"exit\": {\"x\": 266, \"y\": 172, \"width\": 30, \"height\": 44}, \"keys\": [], \"doors\": [{\"y\": 152, \"id\": \"c-left\", \"side\": \"left\", \"height\": 64}], \"width\": 320, \"height\": 240, \"spikes\": [{\"x\": 120, \"y\": 204, \"id\": \"s2\", \"width\": 32, \"height\": 12}], \"buttons\": [], \"platforms\": [{\"x\": 0, \"y\": 216, \"kind\": \"ground\", \"width\": 320, \"height\": 24}]}], \"spawn\": {\"x\": 24, \"y\": 190}, \"titleKey\": \"level.12.title\", \"tolerance\": 10, \"startRoomId\": \"r-a\", \"initialWindows\": [{\"x\": 0, \"y\": 0, \"roomId\": \"r-a\"}, {\"x\": 340, \"y\": 10, \"roomId\": \"r-b\"}, {\"x\": 640, \"y\": -36, \"roomId\": \"r-c\"}]}','2026-12-18 09:32:00','2026-12-23 10:24:29');
/*!40000 ALTER TABLE `levels` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `player_achievements`
--

DROP TABLE IF EXISTS `player_achievements`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `player_achievements` (
  `player_id` bigint unsigned NOT NULL COMMENT '档案 ID',
  `achievement_id` int unsigned NOT NULL COMMENT '成就 ID',
  `unlocked_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '解锁时间',
  PRIMARY KEY (`player_id`,`achievement_id`),
  KEY `idx_player_achievements_achievement` (`achievement_id`),
  CONSTRAINT `fk_pa_achievement` FOREIGN KEY (`achievement_id`) REFERENCES `achievements` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_pa_player` FOREIGN KEY (`player_id`) REFERENCES `players` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='玩家成就解锁记录';
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `player_achievements`
--

LOCK TABLES `player_achievements` WRITE;
/*!40000 ALTER TABLE `player_achievements` DISABLE KEYS */;
INSERT INTO `player_achievements` VALUES (2,1,'2026-12-23 10:44:35'),(2,2,'2026-12-23 10:44:35'),(2,3,'2026-12-23 10:44:35'),(2,4,'2026-12-23 10:44:46'),(2,5,'2026-12-23 10:47:19');
/*!40000 ALTER TABLE `player_achievements` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `players`
--

DROP TABLE IF EXISTS `players`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `players` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '档案 ID',
  `nickname` varchar(64) NOT NULL COMMENT '档案昵称',
  `is_active` tinyint(1) NOT NULL DEFAULT '1' COMMENT '是否为当前选中档案',
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `last_played_at` datetime DEFAULT NULL COMMENT '最近游玩时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_players_nickname` (`nickname`)
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='本地玩家档案';
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `players`
--

LOCK TABLES `players` WRITE;
/*!40000 ALTER TABLE `players` DISABLE KEYS */;
INSERT INTO `players` VALUES (2,'默认档案',1,'2026-12-23 10:35:59','2026-12-25 08:59:18'),(4,'小摩羯',0,'2026-12-23 10:48:48',NULL);
/*!40000 ALTER TABLE `players` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `run_history`
--

DROP TABLE IF EXISTS `run_history`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `run_history` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '记录 ID',
  `player_id` bigint unsigned NOT NULL COMMENT '档案 ID',
  `level_id` int unsigned NOT NULL COMMENT '关卡 ID',
  `time_ms` int unsigned NOT NULL DEFAULT '0' COMMENT '本局用时（毫秒）',
  `steps` int unsigned NOT NULL DEFAULT '0' COMMENT '本局步数',
  `window_moves` int unsigned NOT NULL DEFAULT '0' COMMENT '本局窗口移动次数',
  `result` enum('completed','failed','abandoned') NOT NULL COMMENT '本局结果',
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '结算时间',
  PRIMARY KEY (`id`),
  KEY `idx_run_player_time` (`player_id`,`created_at`),
  KEY `idx_run_level` (`level_id`),
  CONSTRAINT `fk_run_level` FOREIGN KEY (`level_id`) REFERENCES `levels` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_run_player` FOREIGN KEY (`player_id`) REFERENCES `players` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=42 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='每局结算记录';
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `run_history`
--

LOCK TABLES `run_history` WRITE;
/*!40000 ALTER TABLE `run_history` DISABLE KEYS */;
INSERT INTO `run_history` VALUES (2,2,1,12483,0,4,'completed','2026-12-23 10:44:35'),(3,2,1,4500,0,0,'completed','2026-12-23 10:44:46'),(4,2,3,3500,1,0,'completed','2026-12-23 10:44:53'),(5,2,4,8917,1,2,'completed','2026-12-23 10:45:05'),(6,2,5,8217,2,2,'completed','2026-12-23 10:45:16'),(7,2,6,7367,1,1,'completed','2026-12-23 10:45:35'),(8,2,7,8283,2,1,'completed','2026-12-23 10:45:46'),(9,2,8,11517,2,4,'completed','2026-12-23 10:46:00'),(10,2,9,4017,2,0,'completed','2026-12-23 10:46:07'),(11,2,10,7617,2,1,'completed','2026-12-23 10:46:17'),(12,2,11,11317,8,1,'completed','2026-12-23 10:46:31'),(13,2,12,17767,3,3,'completed','2026-12-23 10:46:51'),(14,2,13,24433,8,5,'completed','2026-12-23 10:47:19'),(15,2,10,12867,5,1,'completed','2026-12-23 10:47:42'),(16,2,7,11983,2,1,'completed','2026-12-23 10:55:42'),(17,2,7,20317,1,1,'completed','2026-12-23 10:57:06'),(18,2,1,2950,0,0,'completed','2026-12-23 10:57:54'),(19,2,7,26250,1,1,'completed','2026-12-23 10:58:22'),(20,2,6,48317,1,3,'completed','2026-12-23 10:59:13'),(21,2,1,3817,0,0,'completed','2026-12-23 11:19:21'),(22,2,3,3033,1,0,'completed','2026-12-23 11:19:27'),(23,2,4,8150,1,2,'completed','2026-12-23 11:19:38'),(24,2,1,17933,0,0,'completed','2026-12-23 11:44:18'),(25,2,3,3150,1,0,'completed','2026-12-23 11:44:48'),(26,2,3,3133,1,0,'completed','2026-12-23 11:45:11'),(27,2,4,7350,1,2,'completed','2026-12-23 11:45:33'),(29,2,11,13333,4,1,'completed','2026-12-24 14:15:44'),(30,2,11,8500,3,2,'completed','2026-12-24 14:24:28'),(31,2,1,3150,0,0,'completed','2026-12-24 14:25:40'),(32,2,11,7133,3,1,'completed','2026-12-24 15:03:35'),(33,2,1,3133,0,0,'completed','2026-12-24 15:19:16'),(34,2,1,3450,0,0,'completed','2026-12-24 15:23:55'),(35,2,3,2533,1,0,'completed','2026-12-24 15:24:15'),(36,2,4,6867,1,1,'completed','2026-12-24 15:24:38'),(37,2,5,11133,6,3,'completed','2026-12-24 15:25:45'),(38,2,1,3283,0,0,'completed','2026-12-24 15:49:13'),(39,2,3,3050,1,0,'completed','2026-12-25 08:59:06'),(40,2,4,7883,1,1,'completed','2026-12-25 08:59:16'),(41,2,5,8850,2,2,'completed','2026-12-25 08:59:27');
/*!40000 ALTER TABLE `run_history` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `schema_migrations`
--

DROP TABLE IF EXISTS `schema_migrations`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `schema_migrations` (
  `version` varchar(32) NOT NULL COMMENT '迁移版本号',
  `description` varchar(255) NOT NULL COMMENT '迁移说明',
  `applied_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '执行时间',
  PRIMARY KEY (`version`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='数据库迁移版本';
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `schema_migrations`
--

LOCK TABLES `schema_migrations` WRITE;
/*!40000 ALTER TABLE `schema_migrations` DISABLE KEYS */;
INSERT INTO `schema_migrations` VALUES ('001_init','初始化窗口之外核心业务表','2026-12-17 15:04:51'),('002_seed_achievements','migration 002_seed_achievements.sql','2026-12-18 09:31:38');
/*!40000 ALTER TABLE `schema_migrations` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `settings`
--

DROP TABLE IF EXISTS `settings`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `settings` (
  `player_id` bigint unsigned NOT NULL COMMENT '档案 ID',
  `setting_key` varchar(64) NOT NULL COMMENT '设置键，如 language/theme',
  `setting_value` varchar(512) NOT NULL COMMENT '设置值',
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`player_id`,`setting_key`),
  CONSTRAINT `fk_settings_player` FOREIGN KEY (`player_id`) REFERENCES `players` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='玩家设置';
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `settings`
--

LOCK TABLES `settings` WRITE;
/*!40000 ALTER TABLE `settings` DISABLE KEYS */;
INSERT INTO `settings` VALUES (2,'theme','midnight','2026-12-24 14:01:08');
/*!40000 ALTER TABLE `settings` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Dumping routines for database 'window_outside'
--
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-12-25  9:38:48
