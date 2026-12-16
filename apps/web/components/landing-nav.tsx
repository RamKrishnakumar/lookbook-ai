"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";

let clerkImports: { useAuth: () => { isSignedIn: boolean; isLoaded: boolean }; UserButton: React.ComponentType } | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const clerk = require("@clerk/nextjs");
  clerkImports = { useAuth: clerk.useAuth, UserButton: clerk.UserButton };
} catch {
  // Clerk not available (build time or missing keys)
}

function useClerkAuth() {
  if (!clerkImports) return { isSignedIn: false, isLoaded: false };
  try {
    return clerkImports.useAuth();
  } catch {
    return { isSignedIn: false, isLoaded: false };
  }
}

export function LandingNav() {
  const { isSignedIn, isLoaded } = useClerkAuth();

  if (isLoaded && isSignedIn && clerkImports) {
    const ClerkUserButton = clerkImports.UserButton;
    return (
      <>
        <Link href="/dashboard">
          <Button variant="ghost" size="sm">Dashboard</Button>
        </Link>
        <ClerkUserButton />
      </>
    );
  }

  return (
    <>
      <Link href="/sign-in">
        <Button variant="ghost" size="sm">Sign In</Button>
      </Link>
      <Link href="/sign-up">
        <Button size="sm">Get Started</Button>
      </Link>
    </>
  );
}

export function LandingCta() {
  const { isSignedIn, isLoaded } = useClerkAuth();

  const href = isLoaded && isSignedIn ? "/dashboard" : "/sign-up";
  const label = isLoaded && isSignedIn ? "Go to Dashboard" : "Create Your Lookbook";

  return (
    <Link href={href}>
      <Button size="lg">{label}</Button>
    </Link>
  );
}
