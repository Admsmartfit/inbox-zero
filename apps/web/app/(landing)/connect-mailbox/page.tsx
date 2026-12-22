import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AddAccount } from "@/app/(app)/accounts/AddAccount";
import { MutedText } from "@/components/Typography";
import { auth } from "@/utils/auth";
import { BRAND_NAME, getBrandTitle } from "@/utils/branding";
import { getConnectMailboxNextPath } from "@/utils/connect-mailbox";
import prisma from "@/utils/prisma";

export const metadata: Metadata = {
  title: getBrandTitle("Connect Mailbox"),
  description: `Conecte uma caixa de e-mail do Google ou da Microsoft para continuar no ${BRAND_NAME}.`,
  alternates: { canonical: "/connect-mailbox" },
};

export default async function ConnectMailboxPage(props: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const searchParams = await props.searchParams;
  const session = await auth();

  if (!session?.user) redirect("/login");

  const nextPath = getConnectMailboxNextPath(searchParams?.next);
  const emailAccount = await prisma.emailAccount.findFirst({
    where: { userId: session.user.id },
    select: { id: true },
  });

  if (emailAccount) redirect(nextPath);

  return (
    <div className="flex min-h-screen flex-col justify-center text-foreground">
      <div className="mx-auto flex w-full max-w-md flex-col gap-6 px-4">
        <div className="text-center">
          <h1 className="font-title text-2xl text-foreground">
            Conecte sua caixa de e-mail
          </h1>
          <p className="mt-4 text-muted-foreground">
            Conecte o Gmail ou o Outlook para começar a usar o {BRAND_NAME}.
          </p>
        </div>

        <AddAccount helperText="You can add more mailboxes later from Accounts." />

        <MutedText className="text-center">
          Aqui, Google e Microsoft são usados apenas para conectar os dados da sua caixa de entrada.
        </MutedText>
      </div>
    </div>
  );
}
