import { Injectable } from "@nestjs/common";
import { createCipheriv, createDecipheriv, randomBytes } from "crypto";

@Injectable()
export class ChatCryptoService {
  private readonly key: Buffer;
  constructor() {
    const raw = process.env.CHAT_ENCRYPTION_KEY;
    if (!raw) throw new Error("CHAT_ENCRYPTION_KEY is required");
    this.key = /^[a-fA-F0-9]{64}$/.test(raw)
      ? Buffer.from(raw, "hex")
      : Buffer.from(raw, "utf8");
    if (this.key.length !== 32)
      throw new Error(
        "CHAT_ENCRYPTION_KEY must contain 64 hex characters or 32 UTF-8 bytes",
      );
  }

  encrypt(plainText: string): string {
    const iv = randomBytes(16);
    const cipher = createCipheriv("aes-256-gcm", this.key, iv);

    let encrypted = cipher.update(plainText, "utf8", "hex");
    encrypted += cipher.final("hex");
    const authTag = cipher.getAuthTag().toString("hex");

    return `${iv.toString("hex")}:${authTag}:${encrypted}`;
  }

  decrypt(cipherTextPayload: string): string {
    const parts = cipherTextPayload.split(":");

    if (parts.length !== 3) {
      throw new Error("Invalid encrypted payload format");
    }

    const [ivHex, authTagHex, encryptedText] = parts as [
      string,
      string,
      string,
    ];

    const iv = Buffer.from(ivHex, "hex");
    const authTag = Buffer.from(authTagHex, "hex");
    const decipher = createDecipheriv("aes-256-gcm", this.key, iv);

    decipher.setAuthTag(authTag);

    let decrypted = decipher.update(encryptedText, "hex", "utf8");
    decrypted += decipher.final("utf8");

    return decrypted;
  }
}
