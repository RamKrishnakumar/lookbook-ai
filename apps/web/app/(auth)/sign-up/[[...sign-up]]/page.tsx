"use client";

import { useEffect, useState } from "react";

export default function SignUpPage() {
  const [SignUpComponent, setSignUpComponent] = useState<React.ComponentType | null>(null);

  useEffect(() => {
    import("@clerk/nextjs").then((mod) => {
      setSignUpComponent(() => mod.SignUp);
    });
  }, []);

  return (
    <div className="flex min-h-screen items-center justify-center">
      {SignUpComponent ? <SignUpComponent /> : <p>Loading...</p>}
    </div>
  );
}
