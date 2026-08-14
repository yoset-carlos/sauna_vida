<?php

require __DIR__ . '/vendor/autoload.php';

$app = require_once __DIR__ . '/bootstrap/app.php';
$kernel = $app->make(Illuminate\Contracts\Console\Kernel::class);
$kernel->bootstrap();

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

$sqlFile = __DIR__ . '/../bd/saunavid_db (1).sql';

if (!file_exists($sqlFile)) {
    echo "Error: $sqlFile not found.\n";
    exit(1);
}

echo "Reading SQL dump file...\n";
$content = file_get_contents($sqlFile);

// Disable FK constraints
if (DB::getDriverName() === 'sqlite') {
    DB::statement('PRAGMA foreign_keys = OFF;');
}

// Find all INSERT INTO statements
preg_match_all('/INSERT INTO `([^`]+)` \(([^)]+)\) VALUES\s*([\s\S]+?);/m', $content, $matches, PREG_SET_ORDER);

echo "Found " . count($matches) . " INSERT statement blocks in SQL dump.\n";

$importedTables = [];
$totalRows = 0;

DB::beginTransaction();

try {
    foreach ($matches as $match) {
        $table = $match[1];
        
        // Skip migrations or failed_jobs or password_reset_tokens
        if (in_array($table, ['migrations', 'failed_jobs', 'password_reset_tokens', 'personal_access_tokens'])) {
            continue;
        }

        $sql = "INSERT INTO `$table` (" . $match[2] . ") VALUES " . $match[3] . ";";
        
        try {
            DB::statement($sql);
            if (!isset($importedTables[$table])) {
                $importedTables[$table] = 0;
            }
            $importedTables[$table] += substr_count($match[3], '),(') + 1;
        } catch (\Exception $e) {
            echo "Warning importing $table: " . $e->getMessage() . "\n";
        }
    }

    DB::commit();
    echo "\n=== IMPORT COMPLETED SUCCESSFULLY ===\n";
    foreach ($importedTables as $table => $count) {
        echo "Table [$table]: $count rows imported.\n";
    }

} catch (\Exception $e) {
    DB::rollBack();
    echo "Import failed: " . $e->getMessage() . "\n";
}

if (DB::getDriverName() === 'sqlite') {
    DB::statement('PRAGMA foreign_keys = ON;');
}
