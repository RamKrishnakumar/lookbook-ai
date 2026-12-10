import Link from "next/link";
import Image from "next/image";
import { AppHeader } from "@/components/app-header";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4">
          <Link href="/dashboard" className="flex items-center gap-2 text-lg font-bold">
            <Image src="/logo-icon.svg" alt="LookbookAI" width={24} height={24} />
            LookbookAI
          </Link>
          <AppHeader />
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-8">{children}</main>
    </div>
  );
}
