import type { Metadata } from "next";
import { getHomeMetadata } from "@/app/(landing)/home/home-metadata";
import { HomePage } from "@/app/(landing)/home/HomePage";
import { APP_DEFAULT_LOCALE } from "@/utils/i18n/locales";

// The root layout reads the landing locale header, which would skip prerender.
// This URL uses the default language and has no request data.
export const dynamic = "force-static";

export const metadata: Metadata = getHomeMetadata(APP_DEFAULT_LOCALE);

export default function NewLanding() {
  return <HomePage locale={APP_DEFAULT_LOCALE} />;
}
