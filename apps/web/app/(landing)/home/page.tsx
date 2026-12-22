import type { Metadata } from "next";
import { getHomeMetadata } from "@/app/(landing)/home/home-metadata";
import { HomePage } from "@/app/(landing)/home/HomePage";

// The home page for signed-in visitors, whom next.config sends from "/" to the
// app. English version of "/", linked from the language switcher, so the
// locale header in the root layout must not skip prerender.
export const dynamic = "force-static";

export const metadata: Metadata = getHomeMetadata("en");

export default function EnglishHomePage() {
  return <HomePage locale="en" />;
}
