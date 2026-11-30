export type Row = Record<string, unknown>;
export type Tables = Record<string, Row[]>;

type Order = { col: string; ascending: boolean; nullsFirst: boolean };
type Result = { data: unknown; error: { message: string } | null; count?: number };

/**
 * Banco falso com a forma do supabase-js que o app usa: select, filtros, order, maybeSingle,
 * update e delete. `missingColumns` simula uma coluna que ainda não existe no banco.
 */
export function fakeDb(tables: Tables, missingColumns: string[] = []) {
  class Query {
    private filters: Array<(row: Row) => boolean> = [];
    private orders: Order[] = [];
    private mode: "select" | "update" | "delete" = "select";
    private patch: Row = {};
    private selected = "";
    private head = false;
    private single = false;

    constructor(private readonly table: string) {}

    select(columns: string, options?: { head?: boolean }) {
      this.selected = columns;
      this.head = Boolean(options?.head);
      return this;
    }
    eq(col: string, value: unknown) {
      this.filters.push((row) => row[col] === value);
      return this;
    }
    in(col: string, values: unknown[]) {
      this.filters.push((row) => values.includes(row[col]));
      return this;
    }
    is(col: string, value: null) {
      this.filters.push((row) => (row[col] ?? null) === value);
      return this;
    }
    not(col: string, _operator: "is", value: null) {
      this.filters.push((row) => (row[col] ?? null) !== value);
      return this;
    }
    gte(col: string, value: string) {
      this.filters.push((row) => String(row[col]) >= value);
      return this;
    }
    lte(col: string, value: string) {
      this.filters.push((row) => String(row[col]) <= value);
      return this;
    }
    order(col: string, options?: { ascending?: boolean; nullsFirst?: boolean }) {
      this.orders.push({
        col,
        ascending: options?.ascending ?? true,
        nullsFirst: options?.nullsFirst ?? false,
      });
      return this;
    }
    maybeSingle() {
      this.single = true;
      return this;
    }
    update(patch: Row) {
      this.mode = "update";
      this.patch = patch;
      return this;
    }
    delete() {
      this.mode = "delete";
      return this;
    }

    then<T>(onfulfilled: (value: Result) => T): Promise<T> {
      return this.run().then(onfulfilled);
    }

    private run(): Promise<Result> {
      const missing = missingColumns.find(
        (column) => this.selected.includes(column) || column in this.patch,
      );
      if (missing) {
        return Promise.resolve({
          data: null,
          error: { message: `column ${this.table}.${missing} does not exist` },
        });
      }

      const all = tables[this.table] ?? [];
      const matched = all.filter((row) => this.filters.every((keep) => keep(row)));

      if (this.mode === "update") {
        for (const row of matched) Object.assign(row, this.patch);
        return Promise.resolve({ data: null, error: null });
      }
      if (this.mode === "delete") {
        tables[this.table] = all.filter((row) => !matched.includes(row));
        return Promise.resolve({ data: null, error: null });
      }
      if (this.head) return Promise.resolve({ data: null, error: null, count: matched.length });

      const sorted = [...matched].sort(compareBy(this.orders)).map((row) => ({ ...row }));
      if (this.single) return Promise.resolve({ data: sorted[0] ?? null, error: null });
      return Promise.resolve({ data: sorted, error: null });
    }
  }

  return { from: (table: string) => new Query(table) };
}

/** Ordenação por uma ou mais colunas; nulos vão para o fim, salvo `nullsFirst`. */
function compareBy(orders: Order[]) {
  return (a: Row, b: Row) => {
    for (const { col, ascending, nullsFirst } of orders) {
      const x = a[col] ?? null;
      const y = b[col] ?? null;
      if (x === y) continue;
      if (x === null) return nullsFirst ? -1 : 1;
      if (y === null) return nullsFirst ? 1 : -1;
      const cmp = String(x) < String(y) ? -1 : 1;
      return ascending ? cmp : -cmp;
    }
    return 0;
  };
}
