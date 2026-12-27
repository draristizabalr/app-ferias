import { prisma } from "../src/lib/db";
import { resetState } from "../src/lib/state/repository";

const state = await resetState(prisma);
console.log(
  `Base sembrada: ${state.catalog.length} requisitos, ${state.masters.length} expedientes maestros (version ${state.version})`,
);
await prisma.$disconnect();
