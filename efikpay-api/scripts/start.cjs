const { execSync } = require("node:child_process");

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is missing");

// Keep this app's tables in their own "mobile" schema
const url = new URL(process.env.DATABASE_URL);
url.searchParams.set("schema", "mobile");
process.env.DATABASE_URL = url.toString();

const run = (cmd) => execSync(cmd, { stdio: "inherit", env: process.env });

run("npx prisma migrate deploy");
run("npm start");
