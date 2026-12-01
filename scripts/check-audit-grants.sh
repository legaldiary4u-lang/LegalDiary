#!/usr/bin/env bash
# Fails if the app's MySQL user could change, empty or drop the audit log.
# Needs DB_NAME and APP_USER, and that user's password in MYSQL_PWD. Optional: DB_HOST, DB_PORT.
# By default nothing it runs can alter data. CHECK_DESTRUCTIVE=1 also tries TRUNCATE and DROP:
# use that only on a throwaway database.
set -euo pipefail

: "${DB_NAME:?}" "${APP_USER:?}"
[[ $DB_NAME =~ ^[A-Za-z0-9_]+$ ]] || { echo "Database names may only use letters, digits and _" >&2; exit 1; }

mysql_bin=$(command -v mysql || echo /usr/local/mysql/bin/mysql)
app() { "$mysql_bin" --no-defaults -h"${DB_HOST:-127.0.0.1}" -P"${DB_PORT:-3306}" -u"$APP_USER" -N -B "$@"; }
fail() { echo "FAIL: $1" >&2; exit 1; }

app -e "SELECT COUNT(*) FROM \`$DB_NAME\`.\`audit_log\`" >/dev/null || fail "the app user cannot read the audit log"

# Every privilege that reaches audit_log: server-wide, database-wide (names may be patterns) or on the table.
held=$(app -e "
  SELECT privilege_type FROM information_schema.user_privileges
  UNION SELECT privilege_type FROM information_schema.schema_privileges WHERE '$DB_NAME' LIKE table_schema
  UNION SELECT privilege_type FROM information_schema.table_privileges WHERE table_schema = '$DB_NAME' AND table_name = 'audit_log'
  UNION SELECT privilege_type FROM information_schema.column_privileges WHERE table_schema = '$DB_NAME' AND table_name = 'audit_log'")
grep -qx INSERT <<<"$held" || fail "the app user cannot add to the audit log"
for privilege in UPDATE DELETE DROP ALTER TRIGGER SUPER; do
  ! grep -qx "$privilege" <<<"$held" || fail "the app user holds $privilege on the audit log"
done

refused() {
  local output
  if output=$(app -e "$1" 2>&1); then fail "allowed: $1"; fi
  grep -q 'command denied' <<<"$output" || fail "unexpected error for: $1 ($output)"
}
# WHERE 1 = 0 matches no row, so these change nothing even if they were allowed.
refused "UPDATE \`$DB_NAME\`.\`audit_log\` SET \`action\` = \`action\` WHERE 1 = 0"
refused "DELETE FROM \`$DB_NAME\`.\`audit_log\` WHERE 1 = 0"
if [ "${CHECK_DESTRUCTIVE:-}" = 1 ]; then
  refused "TRUNCATE TABLE \`$DB_NAME\`.\`audit_log\`"
  refused "DROP TABLE \`$DB_NAME\`.\`audit_log\`"
fi
echo "OK: '$APP_USER' can only add to and read the audit log in '$DB_NAME'."
