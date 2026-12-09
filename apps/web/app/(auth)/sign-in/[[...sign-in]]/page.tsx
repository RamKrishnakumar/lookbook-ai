"use client";

import { useEffect, useState } from "react";

export default function SignInPage() {
  const [SignInComponent, setSignInComponent] = useState<React.ComponentType | null>(null);

  useEffect(() => {
    import("@clerk/nextjs").then((mod) => {
      setSignInComponent(() => mod.SignIn);
    });
  }, []);

  return (
    <div className="flex min-h-screen items-center justify-center">
      {SignInComponent ? <SignInComponent /> : <p>Loading...</p>}
    </div>
  );
}
