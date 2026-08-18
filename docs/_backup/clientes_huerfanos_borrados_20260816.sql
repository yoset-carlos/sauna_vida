mysqldump.exe: Couldn't execute 'SELECT /*!40001 SQL_NO_CACHE */ `id`, `nombre`, `dni`, `telefono`, `estado`, `created_at`, `updated_at` FROM `clientes` WHERE NOT EXISTS (SELECT 1 FROM visitas v WHERE v.cliente_id = clientes.id) AND (dni IS NULL OR dni='')': Table 'v' was not locked with LOCK TABLES (1100)
-- MariaDB dump 10.19  Distrib 10.4.32-MariaDB, for Win64 (AMD64)
--
-- Host: localhost    Database: saunavida
-- ------------------------------------------------------
-- Server version	10.11.18-MariaDB

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Dumping data for table `clientes`
--
-- WHERE:  NOT EXISTS (SELECT 1 FROM visitas v WHERE v.cliente_id = clientes.id) AND (dni IS NULL OR dni='')

