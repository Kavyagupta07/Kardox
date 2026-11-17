import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { config } from "../config.js";

let key: Buffer | null = null;

function getKey(): Buffer {
  if (key) return key;
  if (config.payloadKeyBase64) {
    const decoded = Buffer.from(config.payloadKeyBase64, "base64");
    if (decoded.length !== 32) throw new Error("PAYLOAD_ENCRYPTION_KEY must be 32 bytes, base64-encoded");
    key = decoded;
  } else {
    if (config.isProduction) throw new Error("PAYLOAD_ENCRYPTION_KEY is required in production");
    key = randomBytes(32);
  }
  return key;
}

/** AES-256-GCM. Output: base64(iv).base64(tag).base64(ciphertext). */
export function seal(plaintext: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getKey(), iv);
  const body = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), body].map((b) => b.toString("base64")).join(".");
}

export function unseal(sealed: string): string {
  const [iv, tag, body] = sealed.split(".").map((p) => Buffer.from(p, "base64"));
  if (!iv || !tag || !body) throw new Error("Malformed sealed payload");
  const decipher = createDecipheriv("aes-256-gcm", getKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(body), decipher.final()]).toString("utf8");
}
