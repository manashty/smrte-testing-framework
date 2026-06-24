import "dotenv/config";
import { Prisma, PrismaClient } from "@prisma/client";

process.env.DATABASE_URL ||= "postgresql://smrte:smrte@localhost:5432/smrte_testing?schema=public";

export const prisma = new PrismaClient();

export async function audit(action: string, entity: string, entityId: string, detail: Prisma.InputJsonValue = {}) {
  await prisma.auditLog.create({
    data: {
      actor: "local-admin",
      action,
      entity,
      entityId,
      detail
    }
  });
}
