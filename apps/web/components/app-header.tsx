"use client";

import { useEffect, useState } from "react";

export function AppHeader() {
  const [ClerkUserButton, setClerkUserButton] = useState<React.ComponentType | null>(null);

  useEffect(() => {
    const key = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
    if (key?.startsWith("pk_")) {
      import("@clerk/nextjs").then((mod) => {
        setClerkUserButton(() => mod.UserButton);
      });
    }
  }, []);

  if (ClerkUserButton) {
    return <ClerkUserButton />;
  }

  return (
    <div className="text-sm text-muted-foreground">
      Auth disabled
    </div>
  );
}
