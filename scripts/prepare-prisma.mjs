import fs from "node:fs";
import path from "node:path";

const url = process.env.DATABASE_URL ?? "";
const isPostgres = url.startsWith("postgres://") || url.startsWith("postgresql://");

if (!isPostgres) {
  process.exit(0);
}

const schemaPath = path.join(process.cwd(), "prisma", "schema.prisma");
const content = fs.readFileSync(schemaPath, "utf8");
const updated = content.replace(
  /provider\s*=\s*"sqlite"/,
  'provider = "postgresql"'
);

if (updated !== content) {
  fs.writeFileSync(schemaPath, updated, "utf8");
  console.log("prepare-prisma: switched datasource provider to postgresql");
}
