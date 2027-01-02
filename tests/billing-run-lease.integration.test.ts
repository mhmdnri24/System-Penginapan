import "dotenv/config";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";

const databaseUrl = process.env.DATABASE_URL;

test("PostgreSQL grants one concurrent BillingRun lease and fences stale owners", {
  skip: !databaseUrl ? "DATABASE_URL is not configured" : false,
}, async () => {
  const pool = new Pool({ connectionString: databaseUrl, max: 4 });
  const table = `billing_lease_it_${randomUUID().replaceAll("-", "")}`;
  const quotedTable = `public."${table}"`;
  const firstToken = randomUUID();
  const secondToken = randomUUID();

  try {
    await pool.query(`
      CREATE TABLE ${quotedTable} (
        id INTEGER PRIMARY KEY,
        status TEXT NOT NULL,
        "leaseToken" UUID,
        "leaseExpiresAt" TIMESTAMPTZ
      )
    `);
    await pool.query(`INSERT INTO ${quotedTable} (id, status) VALUES (1, 'failed')`);

    const claim = (token: string) => pool.query(
      `
        UPDATE ${quotedTable}
        SET status = 'running',
            "leaseToken" = $1,
            "leaseExpiresAt" = NOW() + INTERVAL '5 minutes'
        WHERE id = 1
          AND status <> 'completed'
          AND (
            status <> 'running'
            OR "leaseExpiresAt" IS NULL
            OR "leaseExpiresAt" <= $2
          )
        RETURNING id, "leaseToken"
      `,
      [token, new Date()],
    );

    const [first, second] = await Promise.all([claim(firstToken), claim(secondToken)]);
    assert.equal(first.rowCount + second.rowCount, 1, "exactly one worker must acquire the lease");

    const winningToken = first.rowCount === 1 ? firstToken : secondToken;
    const losingToken = first.rowCount === 1 ? secondToken : firstToken;
    const current = await pool.query(`SELECT "leaseToken" FROM ${quotedTable} WHERE id = 1`);
    assert.equal(current.rows[0].leaseToken, winningToken);

    // Simulate a crashed worker by expiring its lease, then recover it.
    await pool.query(`UPDATE ${quotedTable} SET "leaseExpiresAt" = NOW() - INTERVAL '1 second' WHERE id = 1`);
    const recovered = await claim(secondToken === winningToken ? firstToken : secondToken);
    assert.equal(recovered.rowCount, 1, "a worker must recover an expired lease");

    // The previous owner must be fenced out from finalizing the run.
    const staleFinalize = await pool.query(
      `UPDATE ${quotedTable} SET status = 'completed' WHERE id = 1 AND "leaseToken" = $1`,
      [winningToken],
    );
    assert.equal(staleFinalize.rowCount, 0, "a stale owner must not finalize after recovery");
  } finally {
    await pool.query(`DROP TABLE IF EXISTS ${quotedTable}`).catch(() => undefined);
    await pool.end();
  }
});
