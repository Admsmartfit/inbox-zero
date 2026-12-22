import type { Metadata } from "next";
import Link from "next/link";
import { BasicLayout } from "@/components/layouts/BasicLayout";
import { ErrorPage } from "@/components/ErrorPage";
import { Button } from "@/components/ui/button";

// The root layout reads the landing locale header, which would skip prerender.
// This URL is English and has no request data.
export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Atualizar o Inbox Zero Desktop",
};

export default function DesktopUpdateRequiredPage() {
  return (
    <BasicLayout>
      <ErrorPage
        title="Atualize o app para computador para entrar"
        description="Esta versão do Inbox Zero Desktop não consegue mais concluir o login. Baixe a versão mais recente, reabra o app e tente entrar novamente."
        button={
          <Button asChild>
            <Link href="/download">Baixar o app mais recente para computador</Link>
          </Button>
        }
      />
    </BasicLayout>
  );
}
