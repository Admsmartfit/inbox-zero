import type { Metadata } from "next";
import Link from "next/link";
import { BasicLayout } from "@/components/layouts/BasicLayout";
import { ErrorPage } from "@/components/ErrorPage";
import { Button } from "@/components/ui/button";

// The root layout reads the landing locale header, which would skip prerender.
// This URL is English and has no request data.
export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "O login no app não foi concluído",
};

export default function AppSignInErrorPage() {
  return (
    <BasicLayout>
      <ErrorPage
        title="O login no app não foi concluído"
        description="Volte ao app e inicie o login novamente. Se você usa o Inbox Zero Desktop e o problema continuar, instale a versão mais recente."
        button={
          <Button asChild>
            <Link href="/download">Baixar o app mais recente para computador</Link>
          </Button>
        }
      />
    </BasicLayout>
  );
}
