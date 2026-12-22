import { BRAND_NAME, SUPPORT_EMAIL } from "@/utils/branding";

export function getRequiresReconsentDescription(options?: {
  includeSupportText?: boolean;
}) {
  const description = `Entre novamente e aprove todas as permissões solicitadas. Se sua organização do Microsoft 365 exigir aprovação do administrador, peça que ele aprove o ${BRAND_NAME} primeiro.`;

  if (!options?.includeSupportText) return description;

  return `${description} Se o erro persistir, fale com o suporte em ${SUPPORT_EMAIL}`;
}

export function getEmailAlreadyLinkedDescription(options?: {
  includeSupportText?: boolean;
}) {
  const description = `Esta caixa de e-mail já está conectada a outra conta do ${BRAND_NAME}. Para usá-la, entre com a conta original e, se necessário, reconecte a caixa em Contas. Se você não consegue acessar essa conta ou acha que ela está duplicada, fale com o suporte para recuperar ou mesclar as contas.`;

  if (!options?.includeSupportText) return description;

  return `${description} Use o chat de suporte ou escreva para ${SUPPORT_EMAIL}.`;
}
