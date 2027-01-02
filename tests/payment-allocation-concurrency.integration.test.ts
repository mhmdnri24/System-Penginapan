import "dotenv/config";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";

const databaseUrl = process.env.DATABASE_URL;

test("PostgreSQL invoice row lock serializes concurrent payment allocations", {
  skip: !databaseUrl ? "DATABASE_URL is not configured" : false,
}, async () => {
  const pool = new Pool({ connectionString: databaseUrl, max: 4 });
  const suffix = randomUUID().replaceAll("-", "");
  const invoices = `public."payment_allocation_invoice_${suffix}"`;
  const allocations = `public."payment_allocation_ledger_${suffix}"`;

  try {
    await pool.query(`CREATE TABLE ${invoices} (id INTEGER PRIMARY KEY, total NUMERIC(15,2) NOT NULL)`);
    await pool.query(`CREATE TABLE ${allocations} (payment_id INTEGER PRIMARY KEY, invoice_id INTEGER NOT NULL, amount NUMERIC(15,2) NOT NULL)`);
    await pool.query(`INSERT INTO ${invoices} (id, total) VALUES (1, 100.00)`);

    const allocate = async (paymentId: number, delayMs: number) => {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        await client.query(`SELECT id FROM ${invoices} WHERE id = 1 FOR UPDATE`);
        const current = await client.query(`SELECT COALESCE(SUM(amount), 0)::numeric AS allocated FROM ${allocations} WHERE invoice_id = 1`);
        const allocated = Number(current.rows[0].allocated);
        const amount = Math.max(0, Math.min(80, 100 - allocated));
        if (delayMs) await new Promise((resolve) => setTimeout(resolve, delayMs));
        if (amount > 0) {
          await client.query(`INSERT INTO ${allocations} (payment_id, invoice_id, amount) VALUES ($1, 1, $2)`, [paymentId, amount]);
        }
        await client.query("COMMIT");
        return amount;
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {
        client.release();
      }
    };

    const amounts = await Promise.all([allocate(1, 150), allocate(2, 0)]);
    const aggregate = await pool.query(`SELECT COALESCE(SUM(amount), 0)::numeric AS allocated FROM ${allocations} WHERE invoice_id = 1`);
    assert.deepEqual(amounts.sort((a, b) => a - b), [20, 80]);
    assert.equal(Number(aggregate.rows[0].allocated), 100);
  } finally {
    await pool.query(`DROP TABLE IF EXISTS ${allocations}`).catch(() => undefined);
    await pool.query(`DROP TABLE IF EXISTS ${invoices}`).catch(() => undefined);
    await pool.end();
  }
});
