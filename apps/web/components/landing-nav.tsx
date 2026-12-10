"use client";

import Link from "next/link";
import { useAuth, UserButton } from "@clerk/nextjs";
import { Button } from "@/components/ui/button";

export function LandingNav() {
  const { isSignedIn, isLoaded } = useAuth();

  if (!isLoaded) {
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

  if (isSignedIn) {
    return (
      <>
        <Link href="/dashboard">
          <Button variant="ghost" size="sm">Dashboard</Button>
        </Link>
        <UserButton />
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
  const { isSignedIn, isLoaded } = useAuth();

  const href = isLoaded && isSignedIn ? "/dashboard" : "/sign-up";
  const label = isLoaded && isSignedIn ? "Go to Dashboard" : "Create Your Lookbook";

  return (
    <Link href={href}>
      <Button size="lg">{label}</Button>
    </Link>
  );
}
