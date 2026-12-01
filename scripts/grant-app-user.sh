#!/usr/bin/env bash
# Gives the app's MySQL user its limited rights on one database: read and change data, but only add to
# and read the audit log, and no schema changes. Safe to re-run; run it after migrations.
# Needs DB_NAME and APP_USER, and the admin password in MYSQL_PWD.
# Optional: DB_HOST, DB_PORT, DB_ADMIN_USER (root), APP_HOST (localhost).
set -euo pipefail

: "${DB_NAME:?}" "${APP_USER:?}"
app_host=${APP_HOST:-localhost}
for name in "$DB_NAME" "$APP_USER"; do
  [[ $name =~ ^[A-Za-z0-9_]+$ ]] || { echo "Database and user names may only use letters, digits and _" >&2; exit 1; }
done
[[ $app_host =~ ^[A-Za-z0-9_.%-]+$ ]] || { echo "APP_HOST has unexpected characters" >&2; exit 1; }

mysql_bin=$(command -v mysql || echo /usr/local/mysql/bin/mysql)
admin() { "$mysql_bin" --no-defaults -h"${DB_HOST:-127.0.0.1}" -P"${DB_PORT:-3306}" -u"${DB_ADMIN_USER:-root}" -N -B "$@"; }
account="'$APP_USER'@'$app_host'"

# Table grants do not follow a renamed table, so remove any left on the earlier names (before granting again).
for old in User RefreshToken Chamber ChamberMember Case Hearing AuditLog; do
  admin -e "REVOKE IF EXISTS ALL PRIVILEGES ON \`$DB_NAME\`.\`$old\` FROM $account"
done
tables=$(admin -e "SELECT table_name FROM information_schema.tables WHERE table_schema = '$DB_NAME'")
[ -n "$tables" ] || { echo "No tables in '$DB_NAME'. Run the migrations first." >&2; exit 1; }
for table in $tables; do
  case $table in
    audit_log) rights="SELECT, INSERT" ;;
    # Outside production the API looks for pending migrations as it starts. It only needs to read the list.
    migrations) rights="SELECT" ;;
    *) rights="SELECT, INSERT, UPDATE, DELETE" ;;
  esac
  admin -e "GRANT $rights ON \`$DB_NAME\`.\`$table\` TO $account"
done
