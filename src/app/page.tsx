import FeriaApp from "@/components/feria/FeriaApp";
import { prisma } from "@/lib/db";
import { getState } from "@/lib/state/repository";

export const dynamic = "force-dynamic";

export default async function Home() {
  const state = await getState(prisma);
  return (
    <FeriaApp
      initialState={{
        catalog: state.catalog,
        masters: state.masters,
        decreto: state.decreto,
      }}
      initialRevision={state.updatedAt}
    />
  );
}
