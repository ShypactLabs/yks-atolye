const {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  scrypt,
} = require("node:crypto");
const { promisify } = require("node:util");
const derive = promisify(scrypt);
const config = { N: 2 ** 17, r: 8, p: 1, maxmem: 192 * 1024 * 1024 };
const format = "yks-notebook-encrypted";
const aad = Buffer.from(format + ":1");
function password(value) {
  if (typeof value !== "string" || value.length < 8 || value.length > 256)
    throw new Error("8–256 karakterlik yedek parolası gir.");
  return value;
}
function bytes(encoded, length) {
  if (typeof encoded !== "string" || !/^[A-Za-z0-9_-]+$/.test(encoded))
    throw new Error("Şifreli yedek geçersiz.");
  const result = Buffer.from(encoded, "base64url");
  if (
    (length && result.length !== length) ||
    result.toString("base64url") !== encoded
  )
    throw new Error("Şifreli yedek geçersiz.");
  return result;
}
async function lockNotebook(data, passphrase) {
  const salt = randomBytes(16),
    iv = randomBytes(12);
  const key = await derive(password(passphrase), salt, 32, config);
  try {
    const cipher = createCipheriv("aes-256-gcm", key, iv);
    cipher.setAAD(aad);
    const ciphertext = Buffer.concat([
      cipher.update(JSON.stringify(data), "utf8"),
      cipher.final(),
    ]);
    return {
      format,
      version: 1,
      salt: salt.toString("base64url"),
      iv: iv.toString("base64url"),
      tag: cipher.getAuthTag().toString("base64url"),
      ciphertext: ciphertext.toString("base64url"),
    };
  } finally {
    key.fill(0);
  }
}
async function unlockNotebook(envelope, passphrase) {
  if (envelope.version !== 1)
    throw new Error("Şifreli yedek sürümü desteklenmiyor.");
  const salt = bytes(envelope.salt, 16),
    iv = bytes(envelope.iv, 12);
  const tag = bytes(envelope.tag, 16),
    ciphertext = bytes(envelope.ciphertext);
  const key = await derive(password(passphrase), salt, 32, config);
  try {
    const decipher = createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAAD(aad);
    decipher.setAuthTag(tag);
    return JSON.parse(
      Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString(
        "utf8",
      ),
    );
  } catch {
    throw new Error("Parola yanlış veya şifreli yedek hasarlı.");
  } finally {
    key.fill(0);
  }
}
module.exports = { lockNotebook, unlockNotebook, format };
