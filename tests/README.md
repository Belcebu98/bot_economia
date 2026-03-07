# Tests del Bot

Tests básicos para validar funcionalidad crítica sin dependencias externas.

## Ejecución

```bash
# Test de helpers de economía
node tests/economy.test.js

# Test de estructura de comandos admin
node tests/admin.test.js

# Simulación local de usuarios (sin VPS/SQLite)
node tests/simulated-users.test.js

# Simulación local de admin/warns (sin VPS/SQLite)
node tests/simulated-admin.test.js
```

## Cobertura

- **economy.test.js**: Valida helpers de transacciones (parseAmount, getUserEconomy)
- **admin.test.js**: Valida que comandos críticos se carguen correctamente
- **simulated-users.test.js**: Simula usuarios en memoria para validar concurrencia, transferencias y cooldowns
- **simulated-admin.test.js**: Simula flujo de warns/unwarn y maxWarns dinámico en memoria

## Agregar más tests

Los tests usan `console.assert()` y no requieren frameworks externos. Para añadir más:

1. Crear archivo `tests/[categoria].test.js`
2. Importar módulos a testear
3. Usar `console.assert()` para validaciones
4. Ejecutar con `node tests/[archivo].js`
