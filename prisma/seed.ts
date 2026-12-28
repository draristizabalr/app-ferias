import { prisma } from "../src/lib/db";
import { ensureSeedAdminUser } from "../src/lib/auth/credentials";
import { resetState } from "../src/lib/state/repository";

const admin = await ensureSeedAdminUser(prisma);
const state = await resetState(
  prisma,
  { username: admin.username, userId: admin.id },
  "SEED",
);
console.log(
  `Base sembrada: usuario ${admin.username}, ${state.catalog.length} requisitos, ${state.masters.length} expedientes maestros (version ${state.version})`,
);
await prisma.$disconnect();
