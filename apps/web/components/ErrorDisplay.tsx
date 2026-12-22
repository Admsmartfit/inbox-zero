"use client";

import Image from "next/image";
import { AlertCircle, WifiOffIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { useIsOnline } from "@/hooks/useIsOnline";
import { logOut } from "@/utils/user";
import { env } from "@/env";
import { localizeServerMessage } from "@/utils/i18n/server-messages";

// TODO would be better to have a consistent definition here. didn't want to break things.
export function ErrorDisplay(props: {
  error: { info?: { error?: string | object }; error?: string | object };
}) {
  const online = useIsOnline();
  const errorMessage =
    safeErrorToString(props.error?.info?.error) ||
    safeErrorToString(props.error?.error);

  if (props.error && !online) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <WifiOffIcon />
          </EmptyMedia>
          <EmptyTitle>Você está sem conexão</EmptyTitle>
          <EmptyDescription>
            Verifique sua conexão com a internet e tente novamente.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  if (errorMessage) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon" className="bg-destructive/10">
            <AlertCircle className="text-destructive" />
          </EmptyMedia>
          <EmptyTitle>Ocorreu um erro</EmptyTitle>
          <EmptyDescription>
            {localizeServerMessage(errorMessage)}
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  if (props.error) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon" className="bg-destructive/10">
            <AlertCircle className="text-destructive" />
          </EmptyMedia>
          <EmptyTitle>Ocorreu um erro</EmptyTitle>
          <EmptyDescription>
            Atualize a página ou fale com o suporte em{" "}
            <a href={`mailto:${env.NEXT_PUBLIC_SUPPORT_EMAIL}`}>
              {env.NEXT_PUBLIC_SUPPORT_EMAIL}
            </a>{" "}
            se o erro persistir.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return null;
}

export const NotLoggedIn = () => (
  <div className="flex flex-col items-center justify-center sm:p-20 md:p-32">
    <div className="text-lg text-gray-700">Você não está conectado 😞</div>
    <Button variant="outline" className="mt-2" onClick={() => logOut("/login")}>
      Entrar
    </Button>
    <div className="mt-8">
      <Image
        src="/images/illustrations/falling.svg"
        alt=""
        width={400}
        height={400}
        unoptimized
        className="dark:brightness-90 dark:invert"
      />
    </div>
  </div>
);

const safeErrorToString = (
  error: string | object | undefined,
): string | null => {
  if (!error) return null;
  if (typeof error === "string") return error;
  if (typeof error === "object") {
    // Handle Zod validation errors with issues array
    if ("issues" in error && Array.isArray(error.issues)) {
      return error.issues
        .map((issue) => issue.message || "Validation error")
        .join(", ");
    }
    // For other objects, try to stringify safely
    try {
      return JSON.stringify(error);
    } catch {
      return "Formato de dados inválido";
    }
  }
  return String(error);
};
