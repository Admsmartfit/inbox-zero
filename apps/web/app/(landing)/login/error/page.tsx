"use client";

import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Suspense, useEffect, useRef } from "react";
import { usePostHog } from "posthog-js/react";
import {
  getEmailAlreadyLinkedDescription,
  getRequiresReconsentDescription,
} from "@/app/(landing)/login/messages";
import { Button } from "@/components/ui/button";
import { ClientBasicLayout } from "@/components/layouts/ClientBasicLayout";
import { ErrorPage } from "@/components/ErrorPage";
import { useUser } from "@/hooks/useUser";
import { LoadingContent } from "@/components/LoadingContent";
import { Loading } from "@/components/Loading";
import { WELCOME_PATH } from "@/utils/config";
import { CrispChatLoggedOutVisible } from "@/components/CrispChat";
import { getAndClearAuthErrorCookie } from "@/utils/auth-cookies";
import { SUPPORT_EMAIL } from "@/utils/branding";
import {
  getPendingAuthProvider,
  trackAuthFailure,
} from "@/utils/analytics/auth-funnel";

const errorMessages: Record<string, { title: string; description: string }> = {
  email_not_found: {
    title: "Conta não autorizada",
    description:
      "Sua conta não está autorizada a acessar este aplicativo. Talvez seu e-mail não faça parte da organização permitida. Fale com o administrador ou tente entrar com outra conta.",
  },
  signup_not_allowed: {
    title: "Cadastro restrito",
    description:
      "Esta instalação só permite cadastro de endereços de e-mail ou domínios específicos. Fale com o administrador ou tente entrar com outra conta.",
  },
  email_already_linked: {
    title: "E-mail já vinculado",
    description: getEmailAlreadyLinkedDescription(),
  },
  account_not_linked: {
    title: "O método de login não corresponde",
    description:
      "Já existe uma conta com este e-mail, mas ela foi criada com outro método de login ou outra conta do provedor. Entre da mesma forma que se cadastrou ou fale com o suporte para reconectarmos as duas.",
  },
  org_invite_invalid_code: {
    title: "Falha no login pelo convite da organização",
    description:
      "Não foi possível concluir o login ao entrar nesta organização. Comece novamente pelo link do convite. Se ainda falhar, entre com a conta original desta caixa de e-mail e aceite o convite de novo.",
  },
  invalid_code: {
    title: "Sessão de login expirada",
    description:
      "Seu link de acesso não é mais válido. Isso pode acontecer se o login foi aberto duas vezes, expirou ou já foi usado. Inicie o login novamente pela página de entrada.",
  },
  requiresreconsent: {
    title: "É preciso renovar as permissões",
    description: getRequiresReconsentDescription(),
  },
};

function LoginErrorContent() {
  const posthog = usePostHog();
  const hasTrackedAuthFailure = useRef(false);
  const { data, isLoading, error } = useUser();
  const router = useRouter();
  const searchParams = useSearchParams();
  const errorCode = searchParams.get("error")?.toLowerCase();
  const reason = searchParams.get("reason")?.toLowerCase();
  const resolvedErrorCode = resolveErrorCode({ errorCode, reason });

  useEffect(() => {
    if (isLoading || data?.id || hasTrackedAuthFailure.current) return;

    hasTrackedAuthFailure.current = true;
    trackAuthFailure(posthog, {
      provider: getPendingAuthProvider(),
      stage: "callback",
      errorCode: resolvedErrorCode,
    });
  }, [data?.id, isLoading, posthog, resolvedErrorCode]);

  // For some reason users are being sent to this page when logged in
  // This will redirect them out of this page to the app
  useEffect(() => {
    if (data?.id) {
      const authErrorCookie = getAndClearAuthErrorCookie();

      if (authErrorCookie) {
        router.push("/accounts");
      } else {
        router.push(WELCOME_PATH);
      }
    }
  }, [data, router]);

  if (isLoading) return <Loading />;
  // will redirect to welcome if user is logged in
  if (data?.id) return <Loading />;

  const errorInfo = resolvedErrorCode ? errorMessages[resolvedErrorCode] : null;
  const title = errorInfo?.title || "Erro ao entrar";
  const supportText = `Se o erro persistir, use o chat de suporte ou escreva para ${SUPPORT_EMAIL}.`;
  const fallbackDescription = resolvedErrorCode
    ? `Tente entrar novamente. (Código do erro: ${resolvedErrorCode}) ${supportText}`
    : `Tente entrar novamente. ${supportText}`;
  const description = errorInfo?.description
    ? `${errorInfo.description} ${supportText}`
    : fallbackDescription;

  return (
    <LoadingContent loading={isLoading} error={error}>
      <ErrorPage
        title={title}
        description={description}
        button={
          <Button asChild>
            <Link href="/login">Entrar</Link>
          </Button>
        }
      />
      {/* <AutoLogOut loggedIn={!!session?.user.email} /> */}
    </LoadingContent>
  );
}

export default function LogInErrorPage() {
  return (
    <ClientBasicLayout>
      <Suspense fallback={<Loading />}>
        <LoginErrorContent />
      </Suspense>

      <Suspense>
        <CrispChatLoggedOutVisible />
      </Suspense>
    </ClientBasicLayout>
  );
}

function resolveErrorCode({
  errorCode,
  reason,
}: {
  errorCode?: string;
  reason?: string;
}) {
  if (reason === "org_invite" && errorCode === "invalid_code") {
    return "org_invite_invalid_code";
  }

  return errorCode;
}
