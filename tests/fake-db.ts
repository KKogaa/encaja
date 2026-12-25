import { isDeepStrictEqual } from "node:util";

type Row = Record<string, unknown>;
type Where = Record<string, unknown>;
type Args = {
  where?: Where;
  data?: Row | Row[];
  create?: Row;
  update?: Row;
  orderBy?: Record<string, "asc" | "desc">;
};

const uniqueKeys: Record<string, string[][]> = {
  creditEntry: [["ownerId", "key"]],
  creditResult: [["ownerId", "kind", "request"]],
  paymentNotice: [["id"]],
  refund: [["purchaseId"]],
  alertedHome: [["ownerId", "homeId"]],
};

const defaults: Record<string, Row> = {
  creditEntry: { byAssistant: false },
  creditReservation: { byAssistant: false },
  purchase: { status: "pending", providerReference: null, paidAt: null },
  refund: { status: "pending" },
};

const isFilter = (value: unknown): value is Row =>
  typeof value === "object" && value !== null && !(value instanceof Date);

const operators: Record<string, (actual: never, wanted: never) => boolean> = {
  gt: (actual, wanted) => actual > wanted,
  gte: (actual, wanted) => actual >= wanted,
  lte: (actual, wanted) => actual <= wanted,
  in: (actual, wanted) => (wanted as unknown[]).includes(actual),
  some: (actual, wanted) =>
    (actual as Row[]).some((row) => matchesField(row, wanted)),
  not: (actual, wanted) => actual !== wanted,
  equals: (actual, wanted) => isDeepStrictEqual(actual, wanted),
};

function matchesField(actual: unknown, wanted: unknown): boolean {
  if (wanted === undefined) return true;
  if (!isFilter(wanted)) return actual === wanted;
  return Object.entries(wanted).every(([name, value]) => {
    const operator = operators[name];
    if (operator) return operator(actual as never, value as never);
    if (actual === null) return false;
    if (isFilter(actual) && name in actual)
      return matchesField(actual[name], value);
    throw new Error(`fakeDb doesn't support the filter "${name}"`);
  });
}

export function fakeDb() {
  const tables = new Map<string, Row[]>();
  let ids = 0;

  const rows = (name: string) => {
    const table = tables.get(name) ?? [];
    tables.set(name, table);
    return table;
  };

  const relations: Record<string, (row: Row) => Row> = {
    purchase: (row) => ({
      refund:
        rows("refund").find(({ purchaseId }) => purchaseId === row.id) ?? null,
    }),
    alertDigest: (row) => ({
      homes: rows("alertedHome").filter(({ digestId }) => digestId === row.id),
    }),
  };

  const related = (name: string, row: Row): Row => ({
    ...row,
    ...relations[name]?.(row),
  });

  const find = (name: string, where: Where = {}) =>
    rows(name).filter((row) =>
      Object.entries(where).every(([field, wanted]) =>
        matchesField(related(name, row)[field], wanted),
      ),
    );

  const duplicate = (name: string, row: Row) =>
    (uniqueKeys[name] ?? []).some((key) =>
      rows(name).some((other) =>
        key.every((field) => other[field] === row[field]),
      ),
    );

  const insert = (name: string, { results, homes, ...data }: Row): Row => {
    const row = {
      id: `${name}_${++ids}`,
      createdAt: new Date(),
      ...defaults[name],
      ...data,
    };
    if (duplicate(name, row)) throw new Error(`Duplicate ${name}`);
    rows(name).push(row);
    const nested = (results as { create: Row } | undefined)?.create;
    if (nested) insert("creditResult", { ...nested, entryId: row.id });
    const sent = (homes as { create: Row[] } | undefined)?.create ?? [];
    sent.forEach((home) =>
      insert("alertedHome", { ...home, digestId: row.id }),
    );
    return row;
  };

  const change = (name: string, { where, data }: Args) => {
    const found = find(name, where);
    found.forEach((row) => Object.assign(row, data));
    return found;
  };

  const sorted = (found: Row[], orderBy: Args["orderBy"]) => {
    const [field, direction] = Object.entries(orderBy ?? {})[0] ?? [];
    if (!field) return found;
    const start = direction === "desc" ? [...found].reverse() : [...found];
    const sign = direction === "desc" ? -1 : 1;
    return start.sort(
      (a, b) => sign * (Number(a[field]) - Number(b[field]) || 0),
    );
  };

  const model = (name: string) => ({
    findMany: async ({ where, orderBy }: Args = {}) =>
      sorted(find(name, where), orderBy).map((row) => related(name, row)),
    findFirst: async ({ where }: Args = {}) => {
      const [row] = find(name, where);
      return row ? related(name, row) : null;
    },
    findUnique: async ({ where }: Args) => {
      const [row] = find(name, where);
      return row ? related(name, row) : null;
    },
    count: async ({ where }: Args = {}) => find(name, where).length,
    aggregate: async ({
      where,
      _sum,
    }: Args & { _sum: Record<string, true> }) => {
      const field = Object.keys(_sum)[0]!;
      const found = find(name, where);
      const total = found.reduce((sum, row) => sum + Number(row[field]), 0);
      return { _sum: { [field]: found.length ? total : null } };
    },
    create: async ({ data }: Args) => ({ ...insert(name, data as Row) }),
    createMany: async ({
      data,
      skipDuplicates,
    }: Args & { skipDuplicates?: boolean }) => {
      const fresh = (data as Row[]).filter(
        (row) => !skipDuplicates || !duplicate(name, row),
      );
      fresh.forEach((row) => insert(name, row));
      return { count: fresh.length };
    },
    update: async (args: Args) => ({ ...change(name, args)[0]! }),
    updateMany: async (args: Args) => ({ count: change(name, args).length }),
    upsert: async ({ where, create, update }: Args) => {
      const [row] = change(name, { where, data: update });
      return { ...(row ?? insert(name, create!)) };
    },
    deleteMany: async ({ where }: Args = {}) => {
      const gone = new Set(find(name, where));
      tables.set(
        name,
        rows(name).filter((row) => !gone.has(row)),
      );
      return { count: gone.size };
    },
  });

  const client: Record<string, unknown> = {
    $executeRaw: async () => 0,
    $transaction: async (
      work: Promise<unknown>[] | ((db: unknown) => Promise<unknown>),
    ) => (Array.isArray(work) ? Promise.all(work) : work(db)),
  };
  const db: unknown = new Proxy(client, {
    get: (target, name: string) => target[name] ?? model(name),
  });

  return {
    db,
    rows,
    insert,
    reset: () => tables.clear(),
  };
}
