import AuthGate from "@/components/auth/AuthGate";

export const dynamic = "force-dynamic";

export default function Home() {
  return <AuthGate />;
}
