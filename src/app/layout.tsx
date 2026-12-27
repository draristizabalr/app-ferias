import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Feria 70° 2027 — Control Jerárquico de Expedientes",
  description:
    "Alcaldía de Manizales · Secretaría del Interior — Control Feria 70° (2027)",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es">
      <body className="bg-background text-foreground antialiased">
        {children}
      </body>
    </html>
  );
}
