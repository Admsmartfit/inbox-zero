import { serverMessagesPtBR } from "@/utils/i18n/server-messages.pt-BR";

// Server errors stay in English because server code compares them by text.
// Only what is shown on screen is translated, and only while the page is in
// Portuguese. Unknown messages are shown unchanged.
export function localizeServerMessage(message: string): string {
  if (typeof document === "undefined") return message;
  if (document.documentElement.lang !== "pt-BR") return message;
  return translateServerMessage(message);
}

export function translateServerMessage(message: string): string {
  const exact = serverMessagesPtBR[message];
  if (exact) return exact;
  for (const [pattern, translation] of patterns) {
    if (pattern.test(message)) return message.replace(pattern, translation);
  }
  return message;
}

const patterns: [RegExp, string][] = [
  [
    /^You already have a signature named (.+)\.$/,
    "Você já tem uma assinatura chamada $1.",
  ],
  [/^You already have a (\/.+) snippet\.$/, "Você já tem um trecho $1."],
  [
    /^You can add up to (\d+) custom servers\.$/,
    "Você pode adicionar até $1 servidores personalizados.",
  ],
  [/^Attach at most (\d+) files\.$/, "Anexe no máximo $1 arquivos."],
  [
    /^The provider doesn't recognize the model "(.+)"\. Check the model name and try again\.$/,
    'O provedor não reconhece o modelo "$1". Confira o nome do modelo e tente novamente.',
  ],
  [
    /^SSO provider with ID "(.+)" already exists$/,
    'Já existe um provedor de SSO com o ID "$1"',
  ],
  [
    /^Request failed with status (\d+)$/,
    "A solicitação falhou com o status $1",
  ],
];
