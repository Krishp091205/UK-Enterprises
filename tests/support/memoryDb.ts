// A small in-memory stand-in for the Supabase client: it really filters, sorts, updates and deletes rows, so a test
// fails when a page or action forgets a filter, not only when a particular call is missing.
export type Row = Record<string, unknown>
type Err = { message: string; code?: string }

export function memoryDb(tables: Record<string, Row[]>, opts: {
  /** table, "table.insert"/"table.update"/"table.delete"/"table.select", or "rpc.name" -> the fault to answer with */
  errors?: Record<string, Err>
  rpc?: Record<string, unknown>
  files?: string[]
} = {}) {
  const errors = opts.errors ?? {}
  const removed: string[] = []
  const rpcCalls: [string, unknown][] = []

  function from(table: string) {
    let op: 'select' | 'insert' | 'update' | 'delete' = 'select'
    let patch: Row = {}
    let range: [number, number] | null = null
    const tests: ((r: Row) => boolean)[] = []
    const sorts: { col: string; asc: boolean; nullsFirst: boolean }[] = []

    function run(): { data: Row[] | null; error: Err | null; count: number | null } {
      const error = errors[`${table}.${op}`] ?? errors[table]
      if (error) return { data: null, error, count: null }
      const all = (tables[table] ??= [])
      if (op === 'insert') { all.push({ ...patch }); return { data: [{ ...patch }], error: null, count: null } }
      const hit = all.filter((r) => tests.every((t) => t(r)))
      if (op === 'update') hit.forEach((r) => Object.assign(r, patch))
      if (op === 'delete') tables[table] = all.filter((r) => !hit.includes(r))
      const rows = hit.map((r) => ({ ...r }))
      rows.sort((a, b) => {
        for (const { col, asc, nullsFirst } of sorts) {
          const x = a[col] as number | null, y = b[col] as number | null
          if (x === y) continue
          if (x == null) return nullsFirst ? -1 : 1
          if (y == null) return nullsFirst ? 1 : -1
          return (x < y ? -1 : 1) * (asc ? 1 : -1)
        }
        return 0
      })
      return { data: range ? rows.slice(range[0], range[1] + 1) : rows, error: null, count: rows.length }
    }

    const q = {
      select: () => q,
      insert: (v: Row) => { op = 'insert'; patch = v; return q },
      update: (v: Row) => { op = 'update'; patch = v; return q },
      delete: () => { op = 'delete'; return q },
      eq: (c: string, v: unknown) => { tests.push((r) => r[c] === v); return q },
      neq: (c: string, v: unknown) => { tests.push((r) => r[c] !== v); return q },
      in: (c: string, v: unknown[]) => { tests.push((r) => v.includes(r[c])); return q },
      order: (col: string, o: { ascending?: boolean; nullsFirst?: boolean } = {}) => {
        const asc = o.ascending ?? true
        sorts.push({ col, asc, nullsFirst: o.nullsFirst ?? !asc }) // Postgres: nulls last going up, first going down
        return q
      },
      range: (a: number, b: number) => { range = [a, b]; return q },
      limit: (n: number) => { range = [0, n - 1]; return q },
      maybeSingle: async () => { const r = run(); return { data: r.data?.[0] ?? null, error: r.error } },
      then: (ok: (v: ReturnType<typeof run>) => unknown, no?: (e: unknown) => unknown) => Promise.resolve().then(run).then(ok, no),
    }
    return q
  }

  const db = {
    from,
    rpc: (name: string, args?: unknown) => {
      rpcCalls.push([name, args])
      const error = errors[`rpc.${name}`] ?? null
      const res = Promise.resolve({ data: error ? null : opts.rpc?.[name] ?? null, error })
      return Object.assign(res, { single: () => res })
    },
    auth: { getUser: async () => ({ data: { user: { id: 'me' } } }) },
    storage: {
      from: (bucket: string) => ({
        exists: async (p: string) => ({ data: (opts.files ?? []).includes(`${bucket}/${p}`) }),
        remove: async (ps: string[]) => { removed.push(...ps.map((p) => `${bucket}/${p}`)); return { error: null } },
        createSignedUrl: async (p: string) => ({ data: { signedUrl: `https://files.test/${bucket}/${p}` } }),
      }),
    },
  }
  return { db: db as never, tables, removed, rpcCalls }
}
