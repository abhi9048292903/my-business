import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const globalForDb = globalThis as unknown as { hisaabDb?: DatabaseSync };

function schemaSql(): string {
  return fs.readFileSync(path.join(process.cwd(), "src/lib/schema.sql"), "utf8");
}

export function getDb(): DatabaseSync {
  const file = process.env.HISAAB_DB || path.join(process.cwd(), "data", "hisaab.db");
  const current = globalForDb as unknown as { hisaabDb?: DatabaseSync; currentFile?: string };
  if (current.hisaabDb && current.currentFile === file) return current.hisaabDb;
  if (current.hisaabDb) {
    try {
      current.hisaabDb.close();
    } catch {}
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec("PRAGMA busy_timeout = 4000;");
  migrate(db);
  current.hisaabDb = db;
  current.currentFile = file;
  return db;
}

const SCHEMA_VERSION = 2;

function tableExists(db: DatabaseSync, name: string): boolean {
  return !!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(name);
}

function columnExists(db: DatabaseSync, table: string, column: string): boolean {
  const rows = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  return rows.some((row) => row.name === column);
}

function addColumn(db: DatabaseSync, table: string, definition: string) {
  const column = definition.split(" ")[0];
  if (!columnExists(db, table, column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${definition};`);
}

/**
 * Brings any older database up to the current schema, then applies schema.sql
 * (all CREATE ... IF NOT EXISTS) so fresh installs and upgraded ones end up identical.
 */
function migrate(db: DatabaseSync) {
  const version = (db.prepare("PRAGMA user_version").get() as { user_version: number }).user_version;
  if (version < SCHEMA_VERSION && tableExists(db, "merchant")) {
    // v1: columns added after the first release.
    addColumn(db, "merchant", "business_type TEXT NOT NULL DEFAULT 'retail'");
    addColumn(db, "items", "item_type TEXT NOT NULL DEFAULT 'product'");
    addColumn(db, "items", "skills TEXT");
    addColumn(db, "items", "service_type TEXT");

    // v2: multi-business. Every owned row gets merchant_id; the single existing
    // business (if any) keeps all of its data and is claimed by the first login
    // whose phone number matches merchant.mobile.
    db.exec("PRAGMA foreign_keys = OFF;");
    db.exec("BEGIN IMMEDIATE");
    try {
      addColumn(db, "merchant", "owner_user_id TEXT");
      const existing = db.prepare("SELECT id FROM merchant ORDER BY created_at LIMIT 1").get() as { id: string } | undefined;
      for (const table of ["categories", "items", "customers", "stock_movements", "ledger_entries", "purchases", "payment_events"]) {
        addColumn(db, table, "merchant_id TEXT");
        if (existing) db.prepare(`UPDATE ${table} SET merchant_id = ? WHERE merchant_id IS NULL`).run(existing.id);
      }
      if (!columnExists(db, "invoices", "merchant_id")) {
        // Invoice numbers were globally unique; they are now unique per business.
        // SQLite cannot drop a UNIQUE constraint, so the table is rebuilt.
        db.exec(`
          CREATE TABLE invoices_v2 (
            id TEXT PRIMARY KEY,
            merchant_id TEXT,
            client_id TEXT,
            seq INTEGER NOT NULL,
            number TEXT NOT NULL,
            customer_id TEXT REFERENCES customers(id),
            customer_name TEXT,
            status TEXT NOT NULL,
            payment_mode TEXT NOT NULL,
            gst_mode TEXT NOT NULL,
            subtotal_paise INTEGER NOT NULL,
            discount_paise INTEGER NOT NULL,
            tax_paise INTEGER NOT NULL,
            total_paise INTEGER NOT NULL,
            bill_discount_percent REAL NOT NULL DEFAULT 0,
            notes TEXT,
            upi_uri TEXT,
            utr TEXT,
            payment_source TEXT,
            paid_at TEXT,
            created_at TEXT NOT NULL,
            UNIQUE (merchant_id, seq),
            UNIQUE (merchant_id, number),
            UNIQUE (merchant_id, client_id)
          );
        `);
        db.prepare(
          `INSERT INTO invoices_v2 SELECT id, ?, client_id, seq, number, customer_id, customer_name, status, payment_mode,
             gst_mode, subtotal_paise, discount_paise, tax_paise, total_paise, bill_discount_percent, notes, upi_uri,
             utr, payment_source, paid_at, created_at FROM invoices`,
        ).run(existing?.id ?? null);
        db.exec("DROP TABLE invoices;");
        db.exec("ALTER TABLE invoices_v2 RENAME TO invoices;");
      }
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    } finally {
      db.exec("PRAGMA foreign_keys = ON;");
    }
  }
  db.exec(schemaSql());
  db.exec(`PRAGMA user_version = ${SCHEMA_VERSION};`);
}

let inTransaction = false;

export function transaction<T>(fn: () => T): T {
  if (inTransaction) return fn();
  const db = getDb();
  inTransaction = true;
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    try {
      db.exec("ROLLBACK");
    } catch {
      /* already rolled back */
    }
    throw error;
  } finally {
    inTransaction = false;
  }
}

export type Merchant = {
  id: string;
  business_name: string;
  mobile: string;
  upi_vpa: string;
  gstin: string | null;
  address: string | null;
  webhook_secret: string;
  printer_width: string;
  business_type: string;
  owner_user_id: string | null;
  created_at: string;
};

export type User = {
  id: string;
  mobile: string;
  name: string | null;
  created_at: string;
  last_login_at: string | null;
};

export type Item = {
  id: string;
  name: string;
  sku: string | null;
  barcode: string | null;
  category_id: string | null;
  category_name?: string | null;
  unit: string;
  price_paise: number;
  gst_rate: number;
  stock_qty: number;
  low_stock_qty: number;
  track_stock: number;
  item_type?: "product" | "service";
  skills?: string | null;
  service_type?: string | null;
  active: number;
  created_at: string;
};

export type Customer = {
  id: string;
  name: string;
  mobile: string | null;
  balance_paise: number;
  created_at: string;
};

export type Invoice = {
  id: string;
  merchant_id: string | null;
  client_id: string | null;
  seq: number;
  number: string;
  customer_id: string | null;
  customer_name: string | null;
  status: string;
  payment_mode: string;
  gst_mode: string;
  subtotal_paise: number;
  discount_paise: number;
  tax_paise: number;
  total_paise: number;
  bill_discount_percent: number;
  notes: string | null;
  upi_uri: string | null;
  utr: string | null;
  payment_source: string | null;
  paid_at: string | null;
  created_at: string;
};

export type InvoiceLine = {
  id: string;
  invoice_id: string;
  item_id: string | null;
  name: string;
  unit: string | null;
  qty: number;
  unit_price_paise: number;
  discount_percent: number;
  discount_paise: number;
  gst_rate: number;
  tax_paise: number;
  cgst_paise: number;
  sgst_paise: number;
  line_total_paise: number;
  note: string | null;
};

export function one<T>(sql: string, ...params: Array<string | number | null>): T | undefined {
  return getDb().prepare(sql).get(...params) as T | undefined;
}

export function many<T>(sql: string, ...params: Array<string | number | null>): T[] {
  return getDb().prepare(sql).all(...params) as unknown as T[];
}
