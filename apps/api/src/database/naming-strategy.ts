import { DefaultNamingStrategy } from 'typeorm';
import { snakeCase } from 'typeorm/util/StringUtils.js';

/**
 * snake_case column names, while entity properties stay camelCase. Unnamed tables are already
 * snake_case in the default strategy. A name given explicitly in a decorator is used as it is.
 */
export class SnakeNamingStrategy extends DefaultNamingStrategy {
  override columnName(propertyName: string, customName: string, embeddedPrefixes: string[]): string {
    return customName || snakeCase(super.columnName(propertyName, '', embeddedPrefixes));
  }

  override joinColumnName(relationName: string, referencedColumnName: string): string {
    return snakeCase(super.joinColumnName(relationName, referencedColumnName));
  }

  override joinTableColumnName(tableName: string, propertyName: string, columnName?: string): string {
    return snakeCase(super.joinTableColumnName(tableName, propertyName, columnName));
  }
}
