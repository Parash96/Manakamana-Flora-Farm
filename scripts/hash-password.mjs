// Usage: npm run hash-password -- '<password>'   -> prints the ADMIN_PASSWORD_HASH value
import { randomBytes, scryptSync } from "node:crypto";

const pw = process.argv[2];
if (!pw) {
  console.error("Usage: npm run hash-password -- <password>");
  process.exit(1);
}
const salt = randomBytes(16);
const hash = scryptSync(pw, salt, 64);
console.log(`scrypt$${salt.toString("base64")}$${hash.toString("base64")}`);
