import "server-only";
import { PrismaLibSql } from "@prisma/adapter-libsql";
import { PrismaClient } from "@/generated/prisma/client";
import { databaseConfig } from "@/lib/database-url";
import { dbConfig } from "./db-config";

const globalForPrisma = globalThis as typeof globalThis & {
  prisma?: PrismaClient;
};

export function getDb(): PrismaClient {
  if (!globalForPrisma.prisma) {
    const { transactionTimeoutMs } = dbConfig();
    globalForPrisma.prisma = new PrismaClient({
      adapter: new PrismaLibSql(databaseConfig(process.env, process.cwd())),
      transactionOptions: {
        maxWait: transactionTimeoutMs,
        timeout: transactionTimeoutMs,
      },
    });
  }
  return globalForPrisma.prisma;
}
