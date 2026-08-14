<?php

$sqlFile = __DIR__ . '/../bd/saunavid_db (1).sql';
if (!file_exists($sqlFile)) {
    echo "SQL file not found at $sqlFile\n";
    exit(1);
}

$dbPath = __DIR__ . '/database/database.sqlite';
echo "Connecting to SQLite database: $dbPath\n";

$pdo = new PDO("sqlite:$dbPath");
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);

$lines = file($sqlFile);
echo "Total lines in SQL: " . count($lines) . "\n";

$tables = [];

foreach ($lines as $line) {
    if (preg_match('/CREATE TABLE `([^`]+)`/', $line, $m)) {
        $tables[] = $m[1];
    }
}

echo "Found tables in SQL dump: " . implode(', ', $tables) . "\n";
