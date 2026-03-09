import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";

const connectionString = process.env.DATABASE_URL!;

// Uses the pg driver directly so Prisma doesn't need a connection pool
// managed separately. PrismaPg maps Prisma queries straight to node-postgres.
const adapter = new PrismaPg({ connectionString });
export const prisma = new PrismaClient({ adapter });
