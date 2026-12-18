const SLOT_RE = /\{\{\s*(.*?)\s*\}\}/g;

const SQL_COMMENT_RE = /--[^\n]*|\/\*[\s\S]*?\*\//g;

const SQL_STRING_LITERAL_RE = /'(?:[^']|'')*'/g;

const SQL_WRITE_VERBS_RE = /\b(INSERT|UPDATE|DELETE|MERGE|EXEC|EXECUTE)\b/i;

const SQL_DDL_VERBS_RE = /\b(CREATE|ALTER|DROP|TRUNCATE)\b/i;

const SQL_UNSAFE_GENERATED_RE = /\b(DROP|DELETE|TRUNCATE|ALTER|EXEC|UNION)\b/i;

/**
 * Checks SQL for safety. It turns values into parameters, tells reading from writing, finds
 * statements that change the structure of the database, and checks SQL that a
 * model wrote before it is run.
 *
 *
 * @example
 * ```js
 * SqlSafetyAnalyzer.validateGeneratedSelectOnlySql("SELECT name FROM customers WHERE id = @p1"); //
 * true
 * SqlSafetyAnalyzer.validateGeneratedSelectOnlySql("DROP TABLE customers"); // false
 * ```
 * @see {@link COMPLIANCE_AUDIT_EVENT_KINDS}
 */
export class SqlSafetyAnalyzer {
  /**
   * Turns the `{{ expression }}` slots of a SQL text into parameters, so a value can never become
   * part of the SQL.
   *
   * @param {string} authoredText The SQL with slots.
   * @returns {{statement: string, parameters: Array<{name: string, expression: string}>}} The SQL
   * with `@p1`, `@p2` and so on, and what each parameter stands for. The same expression gets the
   * same parameter.
   * @see {@link COMPLIANCE_AUDIT_EVENT_KINDS}
   */
  static compileSlots(authoredText: string | null | undefined): { statement: string; parameters: Array<{ name: string; expression: string }> } {
    const text = String(authoredText ?? "");
    const expressionToParam = new Map<string, string>();
    const parameters: Array<{ name: string; expression: string }> = [];
    const statement = text.replace(SLOT_RE, (_: string, exprRaw: string) => {
      const expression = exprRaw.trim();
      let paramName = expressionToParam.get(expression);
      if (!paramName) {
        paramName = `p${parameters.length + 1}`;
        expressionToParam.set(expression, paramName);
        parameters.push({ name: paramName, expression });
      }
      return `@${paramName}`;
    });
    return { statement, parameters };
  }

  /**
   * Removes comments and the content of string literals from SQL, so the rest can be checked for
   * dangerous words.
   *
   * @param {string} statement The SQL.
   * @returns {string} The SQL without comments, with each string replaced by an empty string.
   * @see {@link COMPLIANCE_AUDIT_EVENT_KINDS}
   */
  static stripLiteralsAndComments(statement: unknown): string {
    const withoutComments = String(statement ?? "").replace(SQL_COMMENT_RE, " ");
    return withoutComments.replace(SQL_STRING_LITERAL_RE, "''");
  }

  /**
   * Tells whether a SQL statement reads or writes (`INSERT`, `UPDATE`, `DELETE`, `MERGE`, `EXEC` or
   * `EXECUTE`).
   *
   * @param {string} statement The SQL.
   * @returns {"Read" | "Write"} The kind of access.
   * @see {@link COMPLIANCE_AUDIT_EVENT_KINDS}
   */
  static detectAccess(statement: unknown): "Write" | "Read" {
    return SQL_WRITE_VERBS_RE.test(SqlSafetyAnalyzer.stripLiteralsAndComments(statement)) ? "Write" : "Read";
  }

  /**
   * Tells whether a SQL statement changes the structure of the database (`CREATE`, `ALTER`, `DROP`
   * or `TRUNCATE`).
   *
   * @param {string} statement The SQL.
   * @returns {boolean} `true` when it does.
   * @see {@link COMPLIANCE_AUDIT_EVENT_KINDS}
   */
  static hasDdl(statement: unknown): boolean {
    return SQL_DDL_VERBS_RE.test(SqlSafetyAnalyzer.stripLiteralsAndComments(statement));
  }

  /**
   * Checks that SQL that a model wrote only reads data. It refuses `DROP`, `DELETE`, `TRUNCATE`,
   * `ALTER`, `EXEC` and `UNION`.
   *
   * @param {string} sql The SQL.
   * @returns {boolean} `true` when it is safe to run. Empty SQL is not.
   * @see {@link COMPLIANCE_AUDIT_EVENT_KINDS}
   */
  static validateGeneratedSelectOnlySql(sql: unknown): boolean {
    if (!sql || !String(sql).trim()) return false;
    const stripped = SqlSafetyAnalyzer.stripLiteralsAndComments(sql);
    return !SQL_UNSAFE_GENERATED_RE.test(stripped);
  }
}
