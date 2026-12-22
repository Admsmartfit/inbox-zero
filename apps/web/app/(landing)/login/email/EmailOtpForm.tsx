"use client";

import { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { emailOtp, signIn } from "@/utils/auth-client";
import { buildRedirectUrl, redirectToSafeUrl } from "@/utils/redirect";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function EmailOtpForm({ callbackURL }: { callbackURL: string }) {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    resetField,
    formState: { isSubmitting },
  } = useForm({ defaultValues: { email: "", code: "" } });

  const submit = handleSubmit(async ({ email, code }) => {
    setError(null);
    try {
      if (!sentTo) {
        const address = email.trim().toLowerCase();
        const result = await emailOtp.sendVerificationOtp({
          email: address,
          type: "sign-in",
        });
        if (result.error) {
          setError(
            "Não foi possível enviar o código. Aguarde um minuto e tente novamente.",
          );
          return;
        }
        setSentTo(address);
      } else {
        const result = await signIn.emailOtp({
          email: sentTo,
          otp: code.trim(),
        });
        if (result.error) {
          setError(
            "Código inválido ou expirado. Confira o código ou solicite um novo.",
          );
          return;
        }
        redirectToSafeUrl(callbackURL);
      }
    } catch {
      setError("Não foi possível entrar. Tente novamente.");
    }
  });

  return (
    <form className="space-y-6" onSubmit={submit}>
      <div className="space-y-2 text-center">
        <h1 className="font-title text-2xl">
          {sentTo ? "Verifique seu e-mail" : "Entrar com e-mail"}
        </h1>
        <p className="text-sm text-muted-foreground">
          {sentTo
            ? "Digite seu código de 6 dígitos."
            : "O login por e-mail precisa estar ativado nas Configurações."}
        </p>
      </div>
      {sentTo ? (
        <div className="space-y-2">
          <Label htmlFor="login-code">Código de acesso</Label>
          <Input
            id="login-code"
            autoComplete="one-time-code"
            inputMode="numeric"
            pattern="[0-9]{6}"
            maxLength={6}
            required
            {...register("code")}
          />
        </div>
      ) : (
        <div className="space-y-2">
          <Label htmlFor="login-email">E-mail</Label>
          <Input
            id="login-email"
            type="email"
            autoComplete="email"
            required
            {...register("email")}
          />
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button className="w-full" type="submit" loading={isSubmitting}>
        {sentTo ? "Entrar" : "Enviar código"}
      </Button>
      {sentTo ? (
        <Button
          className="w-full"
          type="button"
          variant="ghost"
          disabled={isSubmitting}
          onClick={() => {
            setSentTo(null);
            setError(null);
            resetField("code");
          }}
        >
          Voltar
        </Button>
      ) : (
        <Button className="w-full" variant="ghost" asChild>
          <Link
            href={buildRedirectUrl("/login/options", { next: callbackURL })}
          >
            Voltar
          </Link>
        </Button>
      )}
    </form>
  );
}
