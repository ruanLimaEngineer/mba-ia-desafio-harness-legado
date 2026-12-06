import { prisma } from './prisma'

/** Lança se o banco não responder. */
export async function pingDatabase(): Promise<void> {
  await prisma.$queryRaw`SELECT 1`
}
