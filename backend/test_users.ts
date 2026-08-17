import { PrismaClient } from './src/generated/prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import * as dotenv from 'dotenv';
dotenv.config();

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

async function main() {
  const users = await prisma.user.findMany({ include: { role: true } });
  const byRole = users.reduce((acc, u) => {
    const r = u.role.roleName;
    if (!acc[r]) acc[r] = [];
    acc[r].push(u.username);
    return acc;
  }, {});
  console.log(JSON.stringify(byRole, null, 2));
}

main().finally(() => prisma.$disconnect());
