"use client";

import { CheckCircleIcon } from "lucide-react";
import { userCount } from "@/utils/config";
import { BRAND_NAME } from "@/utils/branding";

export function WelcomeUpgradeHeader() {
  return (
    <div className="mb-6 flex flex-col items-start sm:mb-8">
      <div className="mx-auto text-center">
        <h2 className="font-title text-sm leading-6 text-blue-600 sm:text-base sm:leading-7">
          Gaste 50% menos tempo com e-mails
        </h2>
        <div>
          <h1 className="mt-1 font-title text-2xl text-gray-900 sm:mt-2 sm:text-3xl">
            Comece seu teste GRÁTIS de 7 dias
          </h1>
          <p className="mt-2 text-base text-gray-900 sm:text-xl">
            {`Junte-se a ${userCount} usuários que usam o ${BRAND_NAME} para ser mais produtivos!`}
          </p>
        </div>
      </div>

      <div className="mx-auto mt-3 flex flex-col items-start gap-1.5 sm:mt-4 sm:gap-2">
        <TrialFeature>Teste 100% sem risco</TrialFeature>
        <TrialFeature>Grátis nos primeiros 7 dias</TrialFeature>
        <TrialFeature>Cancele quando quiser, sem burocracia</TrialFeature>
      </div>
    </div>
  );
}

const TrialFeature = ({ children }: { children: React.ReactNode }) => (
  <p className="flex items-center text-sm text-gray-900 sm:text-base">
    <CheckCircleIcon className="mr-2 h-4 w-4 text-green-500" />
    {children}
  </p>
);
