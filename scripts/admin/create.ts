import readline from "node:readline";
import { createDb } from "../../src/server/db/db";
import { hashPassword, newId } from "../../src/server/auth/password";

// admin:create — buat akun pemilik secara interaktif. Tidak ada kata sandi default.
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const ask = (q: string) => new Promise<string>((resolve) => rl.question(q, resolve));

async function main() {
  const login = (await ask("Nama pengguna admin: ")).trim();
  const password = await ask("Kata sandi (min 10 karakter): ");
  rl.close();
  if (!login || password.length < 10) {
    console.error("Login wajib diisi dan kata sandi minimal 10 karakter.");
    process.exit(1);
  }
  const db = createDb(process.env.DATABASE_PATH || "./data/lolos45.sqlite");
  const existing = db.prepare("SELECT id FROM users WHERE login=?").get(login);
  if (existing) {
    console.error("Login sudah dipakai.");
    process.exit(1);
  }
  db.prepare("INSERT INTO users(id, login, password_hash, is_admin, created_at) VALUES (?,?,?,1,?)").run(
    newId("usr_"), login, hashPassword(password), new Date().toISOString(),
  );
  console.log(`Akun admin '${login}' dibuat.`);
}
main();
