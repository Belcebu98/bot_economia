#!/bin/bash
# Script para limpiar duplicados de usuarios
# Ejecutar en VPS: bash /home/botwhatsapp/deduplicate_users.sh

DB_PATH="/home/botwhatsapp/src/database/database.db"
SQLITE="sqlite3"

echo "🧹 LIMPIEZA DE USUARIOS DUPLICADOS"
echo "==================================="
echo ""

# Hacer backup antes de cualquier operación
BACKUP_PATH="/home/botwhatsapp/src/database/backups/database_dedup_$(date +%Y%m%d_%H%M%S).db"
mkdir -p $(dirname "$BACKUP_PATH")
cp "$DB_PATH" "$BACKUP_PATH"
echo "✅ Backup creado: $BACKUP_PATH"
echo ""

# Encontrar JIDs duplicados
DUPES=$($SQLITE "$DB_PATH" "
    SELECT jid FROM users_v2 
    WHERE jid IS NOT NULL AND jid != ''
    GROUP BY jid HAVING COUNT(*) > 1
")

if [ -z "$DUPES" ]; then
    echo "✨ No hay JIDs duplicados"
    exit 0
fi

echo "🔍 JIDs duplicados encontrados:"
echo "$DUPES" | while read jid; do
    COUNT=$($SQLITE "$DB_PATH" "SELECT COUNT(*) FROM users_v2 WHERE jid = '$jid'")
    echo "   • $jid: $COUNT registros"
done
echo ""

# Estrategia: Mantener el registro más reciente (mayor countMsg) de cada JID
echo "🔄 Deduplicando... (mantener el usuario más activo)"

$SQLITE "$DB_PATH" << EOF
BEGIN TRANSACTION;

-- Tabla temporal con datos limpios (mantener el registro más activo de cada JID)
CREATE TEMPORARY TABLE users_v2_clean AS
SELECT *
FROM users_v2
WHERE id IN (
    SELECT MAX(id) as id
    FROM users_v2
    WHERE jid IS NOT NULL AND jid != ''
    GROUP BY jid
)
OR jid IS NULL OR jid = '';

-- Contar registros limpios
SELECT 'Registros después de limpiar:' as info, COUNT(*) as count FROM users_v2_clean;

COMMIT;
EOF

# Aplicar cambios
echo ""
echo "⚠️  Reemplazando tabla original..."

$SQLITE "$DB_PATH" << EOF
BEGIN TRANSACTION;

-- Renombrar tabla vieja
ALTER TABLE users_v2 RENAME TO users_v2_old;

-- Crear nueva tabla sin duplicados
CREATE TABLE users_v2 (
    id TEXT PRIMARY KEY,
    jid TEXT UNIQUE,
    lid TEXT,
    name TEXT,
    wallet INTEGER DEFAULT 0,
    bank INTEGER DEFAULT 0,
    gems INTEGER DEFAULT 0,
    countMsg INTEGER DEFAULT 0,
    warn INTEGER DEFAULT 0,
    ban INTEGER DEFAULT 0,
    limit INTEGER DEFAULT 0,
    cooldowns TEXT,
    lastMsg INTEGER DEFAULT 0
);

-- Insertar datos limpios (mantener el más activo)
INSERT INTO users_v2
SELECT DISTINCT ON (COALESCE(jid, lid))
    id, jid, lid, name, wallet, bank, gems, countMsg, warn, ban, limit, cooldowns, lastMsg
FROM users_v2_old
WHERE jid IS NOT NULL AND jid != ''
ORDER BY COALESCE(jid, lid), countMsg DESC;

-- Usuarios sin JID
INSERT INTO users_v2
SELECT id, jid, lid, name, wallet, bank, gems, countMsg, warn, ban, limit, cooldowns, lastMsg
FROM users_v2_old
WHERE (jid IS NULL OR jid = '') AND (lid IS NULL OR lid = '');

-- Borrar tabla vieja
DROP TABLE users_v2_old;

COMMIT;
EOF

echo "✅ Deduplicación completada"
echo ""
echo "📊 Resultado final:"
bash /home/botwhatsapp/check_users.sh
