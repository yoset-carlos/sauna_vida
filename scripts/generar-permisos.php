<?php

// Contrato generado desde el catálogo PHP sin arrancar Laravel ni conectarse a MySQL.
require __DIR__.'/../backend/vendor/autoload.php';
$catalogo = require __DIR__.'/../backend/config/permisos.php';
$enum = array_map(fn (App\Enums\Permiso $permiso) => $permiso->value, App\Enums\Permiso::cases());
if (array_diff(array_keys($catalogo), $enum) || count($catalogo) !== count($enum)) throw new RuntimeException('Enum y catálogo no coinciden.');
$salida = "// Generado por scripts/generar-permisos.php; no editar a mano.\nexport const CODIGOS_PERMISO = ".json_encode(array_keys($catalogo), JSON_PRETTY_PRINT|JSON_UNESCAPED_UNICODE)." as const;\nexport type PermissionCode = typeof CODIGOS_PERMISO[number];\nexport type Rol = 'Administrador' | 'Recepcionista';\n";
$destino = __DIR__.'/../frontend/src/types/permisos.ts';
if (in_array('--check', $argv, true)) {
    if (!is_file($destino) || str_replace("\r\n", "\n", file_get_contents($destino)) !== $salida) { fwrite(STDERR, "El contrato de permisos requiere regeneración.\n"); exit(1); }
    echo "Catálogo PHP y TypeScript coincidentes (95 códigos).\n";
} else {
    if (!is_dir(dirname($destino))) mkdir(dirname($destino), 0775, true);
    file_put_contents($destino, $salida);
}
