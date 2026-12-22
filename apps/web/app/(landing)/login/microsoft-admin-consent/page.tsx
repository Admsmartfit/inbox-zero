import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import { CheckCircle2Icon } from "lucide-react";
import { AlertBasic } from "@/components/Alert";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/Logo";
import { getEnabledLoginProviders } from "@/utils/oauth/login-providers";
import { BRAND_NAME, SUPPORT_EMAIL, getBrandTitle } from "@/utils/branding";

export const metadata: Metadata = {
  title: getBrandTitle("Microsoft admin consent"),
  description: `Aprove o ${BRAND_NAME} para sua organização do Microsoft 365.`,
  alternates: { canonical: "/login/microsoft-admin-consent" },
};

export default async function MicrosoftAdminConsentPage(props: {
  searchParams?: Promise<Record<string, string>>;
}) {
  const searchParams = await props.searchParams;
  const hasMicrosoftLogin = getEnabledLoginProviders().has("microsoft");

  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="mx-auto grid min-h-screen w-full max-w-6xl gap-14 px-6 py-12 md:grid-cols-[minmax(0,1fr)_minmax(320px,420px)] md:items-center lg:px-8">
        <section className="max-w-xl">
          <Logo className="mb-12 h-auto w-56 text-primary" />
          <h1 className="font-title text-4xl font-semibold tracking-normal text-foreground sm:text-5xl">
            Aprovar o {BRAND_NAME} para sua organização
          </h1>
          <p className="mt-6 text-lg leading-8 text-muted-foreground">
            Conceda o consentimento de administrador da Microsoft para toda a organização, para que os usuários conectem suas próprias caixas do Outlook sem que cada aprovação seja bloqueada pela TI.
          </p>

          <AdminConsentStatus
            status={searchParams?.status}
            error={searchParams?.error}
          />

          <div className="mt-12 space-y-6">
            {hasMicrosoftLogin ? (
              <Button
                asChild
                variant="outline"
                size="lg"
                className="w-full py-6"
              >
                <a
                  href="/api/outlook/admin-consent"
                  className="flex items-center justify-center"
                >
                  <Image
                    src="/images/microsoft.svg"
                    alt="Microsoft"
                    width={24}
                    height={24}
                    unoptimized
                  />
                  <span className="ml-3">
                    Conceder consentimento de administrador na Microsoft
                  </span>
                </a>
              </Button>
            ) : (
              <AlertBasic
                variant="destructive"
                title="O login da Microsoft não está configurado"
                description={`Configure o OAuth da Microsoft antes de conceder o consentimento de administrador. Se precisar de ajuda, escreva para ${SUPPORT_EMAIL}.`}
              />
            )}

            <p className="text-center text-sm text-muted-foreground">
              <Link
                href="/login"
                className="font-medium text-foreground hover:underline"
              >
                Voltar ao login
              </Link>
            </p>
          </div>
        </section>

        <section className="space-y-8">
          {ADMIN_CONSENT_POINTS.map((point) => (
            <div key={point.title} className="flex gap-4">
              <CheckCircle2Icon className="mt-1 size-7 shrink-0 text-green-500" />
              <div>
                <h2 className="text-base font-semibold uppercase tracking-normal text-foreground">
                  {point.title}
                </h2>
                <p className="mt-1 text-base leading-7 text-muted-foreground">
                  {point.description}
                </p>
              </div>
            </div>
          ))}
        </section>
      </div>
    </main>
  );
}

const ADMIN_CONSENT_POINTS = [
  {
    title: "Integração com o Microsoft 365",
    description: "Funciona com sua organização atual do Microsoft Entra.",
  },
  {
    title: "Aprovação para toda a organização",
    description: "Aprova as permissões da Microsoft uma única vez para os usuários elegíveis.",
  },
  {
    title: "Conexão por usuário",
    description: "Cada usuário ainda entra e conecta a própria caixa de e-mail.",
  },
  {
    title: "Controle do administrador",
    description: "Gerencie o acesso depois em Aplicativos Empresariais do Microsoft Entra.",
  },
] as const;

function AdminConsentStatus({
  status,
  error,
}: {
  status?: string;
  error?: string;
}) {
  if (status === "success") {
    return (
      <AlertBasic
        className="mt-8"
        variant="success"
        title="Consentimento de administrador concedido"
        description="Os usuários da sua organização já podem entrar com a Microsoft e conectar a própria caixa do Outlook."
      />
    );
  }

  if (!error) return null;

  return (
    <AlertBasic
      className="mt-8"
      variant="destructive"
      title="O consentimento de administrador não foi concluído"
      description="Tente novamente com uma conta de administrador do Microsoft 365 autorizada a conceder consentimento para toda a organização."
    />
  );
}
