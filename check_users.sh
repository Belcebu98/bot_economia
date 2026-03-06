#!/bin/bash
# Script para diagnosticar y corregir el conteo de usuarios
# Ejecutar en VPS: bash /home/botwhatsapp/check_users.sh

DB_PATH="/home/botwhatsapp/src/database/database.db"
SQLITE="sqlite3"

echo "🔍 ANÁLISIS DE CONTEO DE USUARIOS"
echo "=================================="
echo ""

# Total de filas en la tabla
TOTAL_ROWS=$($SQLITE "$DB_PATH" "SELECT COUNT(*) FROM users_v2")
echo "📋 Total de FILAS en users_v2: $TOTAL_ROWS"

# Usuarios únicos por JID
UNIQUE_JID=$($SQLITE "$DB_PATH" "SELECT COUNT(DISTINCT jid) FROM users_v2 WHERE jid IS NOT NULL AND jid != ''")
echo "🔗 Usuarios ÚNICOS por JID: $UNIQUE_JID"

# Usuarios únicos por LID
UNIQUE_LID=$($SQLITE "$DB_PATH" "SELECT COUNT(DISTINCT lid) FROM users_v2 WHERE lid IS NOT NULL AND lid != ''")
echo "📌 Usuarios ÚNICOS por LID: $UNIQUE_LID"

# Usuarios únicos combinados (JID O LID)
UNIQUE_COMBINED=$($SQLITE "$DB_PATH" "
    SELECT COUNT(*) FROM (
        SELECT DISTINCT COALESCE(jid, lid) as id 
        FROM users_v2 
        WHERE (jid IS NOT NULL AND jid != '') OR (lid IS NOT NULL AND lid != '')
    )
")
echo "✨ Usuarios ÚNICOS (JID O LID): $UNIQUE_COMBINED"

echo ""
echo "📊 DESGLOSE:"

# Con JID válido
WITH_JID=$($SQLITE "$DB_PATH" "SELECT COUNT(*) FROM users_v2 WHERE jid IS NOT NULL AND jid LIKE '%@s.whatsapp.net'")
echo "   • Con JID válido (@s.whatsapp.net): $WITH_JID"

# Con LID pero sin JID
WITH_LID_NO_JID=$($SQLITE "$DB_PATH" "SELECT COUNT(*) FROM users_v2 WHERE lid IS NOT NULL AND (jid IS NULL OR jid = '')")
echo "   • Con LID pero sin JID: $WITH_LID_NO_JID"

# Duplicados (mismo usuario guardado 2+ veces)
DUPLICATES=$($SQLITE "$DB_PATH" "
    SELECT COUNT(*) FROM (
        SELECT jid FROM users_v2 WHERE jid IS NOT NULL AND jid != ''
        GROUP BY jid HAVING COUNT(*) > 1
    )
")
echo "   • JIDs duplicados: $DUPLICATES"

echo ""
echo "✅ RECOMENDACIÓN:"
if [ "$UNIQUE_COMBINED" -lt "$TOTAL_ROWS" ]; then
    DUPLICATED=$((TOTAL_ROWS - UNIQUE_COMBINED))
    echo "   Tienes $DUPLICATED filas DUPLICADAS que deberías limpiar"
    echo "   Ejecuta: bash /home/botwhatsapp/deduplicate_users.sh"
else
    echo "   ✨ Datos limpios, sin duplicados detectados"
fi
