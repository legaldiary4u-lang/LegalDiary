#!/usr/bin/env bash
# Sets up the local databases, runs the migrations and creates the app's limited MySQL user.
# Run it once, and again after adding a migration. Safe to re-run.
# Settings come from apps/api/.env (environment variables win). The admin password is asked for, never saved.
set -euo pipefail
cd "$(dirname "$0")/.."

setting() {
  local value="${!1:-}"
  [ -n "$value" ] || value=$(grep -E "^$1=" apps/api/.env | head -n1 | cut -d= -f2- || true)
  [ -n "$value" ] || { echo "Missing $1 in apps/api/.env" >&2; return 1; }
  printf '%s' "$value"
}
port=$(setting DB_PORT)
db=$(setting DB_NAME)
test_db=$(setting TEST_DB_NAME)
app_user=$(setting DB_USERNAME)
app_password=$(setting DB_PASSWORD)
admin_user=${DB_ADMIN_USER:-root}

if [ "$app_user" = "$admin_user" ] || [ "$app_user" = root ]; then
  echo "DB_USERNAME must be the app's own limited user, not an admin account." >&2; exit 1
fi
for name in "$db" "$test_db" "$app_user"; do
  [[ $name =~ ^[A-Za-z0-9_]+$ ]] || { echo "Database and user names may only use letters, digits and _" >&2; exit 1; }
done
[ "$db" != "$test_db" ] || { echo "TEST_DB_NAME must differ from DB_NAME" >&2; exit 1; }
case $app_password in *\'*|*\\*) echo "DB_PASSWORD must not contain quotes or backslashes" >&2; exit 1 ;; esac

mysql_bin=$(command -v mysql || echo /usr/local/mysql/bin/mysql)
read -rsp "MySQL password for '$admin_user' on port $port: " admin_password; echo
admin() { MYSQL_PWD="$admin_password" "$mysql_bin" --no-defaults -h127.0.0.1 -P"$port" -u"$admin_user" -N -B "$@"; }

echo "Creating databases and the '$app_user' user…"
admin <<SQL
CREATE DATABASE IF NOT EXISTS \`$db\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE IF NOT EXISTS \`$test_db\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS '$app_user'@'localhost' IDENTIFIED BY '$app_password';
ALTER USER '$app_user'@'localhost' IDENTIFIED BY '$app_password';
GRANT ALL PRIVILEGES ON \`$test_db\`.* TO '$app_user'@'localhost';
SQL

# Migrations need to create tables and triggers, so they run as the admin user.
for target in "$db" "$test_db"; do
  echo "Running migrations on '$target'…"
  (cd apps/api && DB_HOST=127.0.0.1 DB_PORT="$port" DB_NAME="$target" DB_USERNAME="$admin_user" DB_PASSWORD="$admin_password" npm run migration:run)
done

# The app user can read and change data, but can only add and read audit log rows, and cannot alter the schema.
echo "Granting table access on '$db'…"
# Table grants do not follow a renamed table, so remove any left on the earlier names (before granting again).
for old in User RefreshToken Chamber ChamberMember Case Hearing AuditLog; do
  admin -e "REVOKE IF EXISTS ALL PRIVILEGES ON \`$db\`.\`$old\` FROM '$app_user'@'localhost'"
done
tables=$(admin -e "SELECT table_name FROM information_schema.tables WHERE table_schema = '$db' AND LOWER(table_name) <> 'migrations'")
for table in $tables; do
  case $table in
    audit_log) rights="SELECT, INSERT" ;;
    *) rights="SELECT, INSERT, UPDATE, DELETE" ;;
  esac
  admin -e "GRANT $rights ON \`$db\`.\`$table\` TO '$app_user'@'localhost'"
done

MYSQL_PWD="$app_password" "$mysql_bin" --no-defaults -h127.0.0.1 -P"$port" -u"$app_user" -N -e "SELECT COUNT(*) FROM \`$db\`.\`user\`" >/dev/null
echo "Done. The app user '$app_user' can connect on port $port. Restart the API with: npm run dev:api"
