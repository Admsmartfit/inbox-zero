"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ErrorPage } from "@/components/ErrorPage";
import { ClientBasicLayout } from "@/components/layouts/ClientBasicLayout";
import { Button } from "@/components/ui/button";
import { createClientLogger } from "@/utils/logger-client";

const logger = createClientLogger("not-found");

export default function NotFound() {
  const pathname = usePathname();

  useEffect(() => {
    logger.warn("Page not found", { pathname });
  }, [pathname]);

  return (
    <ClientBasicLayout>
      <ErrorPage
        title="Página não encontrada"
        description="A página que você procura não foi encontrada."
        button={
          <div className="flex flex-wrap justify-center gap-2">
            <Button asChild>
              <Link href="/">Voltar ao início</Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="https://docs.getinboxzero.com">Documentação</Link>
            </Button>
          </div>
        }
      />
    </ClientBasicLayout>
  );
}
