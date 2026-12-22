"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { type SubmitHandler, useForm } from "react-hook-form";
import { useRouter, useSearchParams } from "next/navigation";
import { usePostHog } from "posthog-js/react";
import type { Properties } from "posthog-js";
import { survey } from "@/app/(landing)/welcome/survey";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/Input";
import { env } from "@/env";
import {
  completedOnboardingAction,
  saveOnboardingAnswersAction,
} from "@/utils/actions/onboarding";
import { useOnboardingAnalytics } from "@/hooks/useAnalytics";
import { useSignUpEvent } from "@/hooks/useSignupEvent";
import { usePremium } from "@/hooks/usePremium";

const surveyId = env.NEXT_PUBLIC_POSTHOG_ONBOARDING_SURVEY_ID;

type Inputs = Record<"$survey_response" | `$survey_response_${number}`, string>;

export const OnboardingForm = (props: { questionIndex: number }) => {
  const { questionIndex } = props;

  const posthog = usePostHog();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [showOtherInput, setShowOtherInput] = useState(false);
  const { isPremium } = usePremium();

  const analytics = useOnboardingAnalytics("welcome");
  const hasTrackedStart = useRef(false);

  useSignUpEvent();

  useEffect(() => {
    const currentQuestion = survey.questions[questionIndex];

    if (questionIndex === 0 && !hasTrackedStart.current) {
      hasTrackedStart.current = true;
      analytics.onStart({
        step: questionIndex + 1,
        stepKey: currentQuestion.key,
        totalSteps: survey.questions.length,
      });
    }

    analytics.onStepViewed({
      step: questionIndex + 1,
      stepKey: currentQuestion.key,
      totalSteps: survey.questions.length,
      isOptional: Boolean(currentQuestion.skippable),
    });
  }, [analytics, questionIndex]);

  const {
    register,
    handleSubmit,
    watch,
    getValues,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<Inputs>();

  const name =
    questionIndex === 0
      ? "$survey_response"
      : (`$survey_response_${questionIndex}` as const);

  const isFinalQuestion = questionIndex === survey.questions.length - 1;
  const currentQuestion = survey.questions[questionIndex];

  const submitPosthog = useCallback(
    (responses: Properties) => {
      analytics.onComplete({
        step: questionIndex + 1,
        stepKey: currentQuestion.key,
        totalSteps: survey.questions.length,
        destination: isPremium ? "setup" : "welcome-upgrade",
      });
      // Index-based `$survey_response` / `$survey_response_N` keys — legacy PostHog
      // format still supported. Migrating to ID-based keys needs question UUIDs from
      // the PostHog survey and would break historical response mapping.
      if (!surveyId) return;
      posthog.capture("survey sent", { ...responses, $survey_id: surveyId });
    },
    [posthog, analytics, questionIndex, currentQuestion.key, isPremium],
  );

  const onSubmit: SubmitHandler<Inputs> = useCallback(
    async (data) => {
      const answer = data[name];

      // ask user to fill in other input
      if (answer === "Other") {
        setShowOtherInput(true);
        setValue(name, "");
        return;
      }
      setShowOtherInput(false);

      const newSeachParams = new URLSearchParams(searchParams);
      newSeachParams.set("question", (questionIndex + 1).toString());
      newSeachParams.set(name, answer);

      const stepProperties = {
        step: questionIndex + 1,
        stepKey: currentQuestion.key,
        totalSteps: survey.questions.length,
        nextStep: isFinalQuestion ? undefined : questionIndex + 2,
        nextStepKey: survey.questions[questionIndex + 1]?.key,
        isOptional: Boolean(currentQuestion.skippable),
      };

      if (!answer && currentQuestion.skippable) {
        analytics.onSkip(stepProperties);
      } else {
        analytics.onNext(stepProperties);
      }

      const responses = getResponses(newSeachParams);
      await saveOnboardingAnswersAction({
        surveyId,
        questions: survey.questions,
        answers: responses,
      });

      // submit on last question
      if (isFinalQuestion) {
        submitPosthog(responses);
        await completedOnboardingAction();

        if (isPremium) {
          router.push("/setup");
        } else {
          router.push("/welcome-upgrade");
        }
      } else {
        router.push(`/welcome?${newSeachParams}`);
      }
    },
    [
      name,
      questionIndex,
      router,
      searchParams,
      submitPosthog,
      setValue,
      isFinalQuestion,
      analytics,
      currentQuestion.key,
      currentQuestion.skippable,
      isPremium,
    ],
  );

  const question = currentQuestion;

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex justify-center">
      <div>
        <div className="my-4 text-lg">{question.question}</div>
        {question.choices && (
          <div className="grid gap-2">
            {question.choices?.map((answer) => (
              <Button
                key={answer}
                variant={
                  watch(name)?.includes(answer) ? "secondary" : "outline"
                }
                type="button"
                // quick and dirty radio button implementation
                onClick={(e) => {
                  if (question.type === "multiple_choice") {
                    const values = new Set(getValues(name)?.split(","));
                    if (values.has(answer)) {
                      values.delete(answer);
                    } else {
                      values.add(answer);
                    }

                    const newValue = Array.from(values).join(",");
                    setValue(name, newValue);
                  } else {
                    setValue(name, answer);
                    handleSubmit(onSubmit)(e);
                  }
                }}
              >
                {ANSWER_LABELS[answer] ?? answer}
              </Button>
            ))}

            {showOtherInput && (
              <Input
                type="text"
                name={name}
                registerProps={register(name)}
                error={errors[name]}
              />
            )}
          </div>
        )}
        {question.type === "open" && (
          <div>
            <Input
              type="text"
              autosizeTextarea
              rows={3}
              name={name}
              registerProps={register(name)}
              error={errors[name]}
              placeholder="Opcional"
            />
            <Button
              className="mt-4 w-full"
              type="submit"
              loading={isSubmitting}
            >
              Começar
            </Button>
          </div>
        )}

        {(question.type === "multiple_choice" ||
          showOtherInput ||
          question.skippable) && (
          <Button className="mt-4 w-full" type="submit" loading={isSubmitting}>
            {question.skippable ? "Pular" : "Avançar"}
          </Button>
        )}
      </div>
    </form>
  );
};

function getResponses(seachParams: URLSearchParams): Record<string, string> {
  const responses = survey.questions.reduce(
    (acc, _q, i) => {
      const name =
        i === 0 ? "$survey_response" : (`$survey_response_${i}` as const);
      acc[name] = seachParams.get(name) ?? "";
      return acc;
    },
    {} as Record<string, string>,
  );

  return responses;
}

// The English answers are what gets stored, so only the labels are translated.
const ANSWER_LABELS: Record<string, string> = {
  "AI Personal Assistant": "Assistente pessoal de IA",
  "Bulk Unsubscriber": "Cancelamento de inscrições em massa",
  "Cold Email Blocker": "Bloqueador de e-mails de prospecção",
  "Reply/Follow-up Tracker": "Controle de respostas e acompanhamentos",
  "Email Analytics": "Análise de e-mails",
  Founder: "Fundador(a)",
  Executive: "Executivo(a)",
  "Small Business Owner": "Dono(a) de pequena empresa",
  "Software Engineer": "Engenheiro(a) de software",
  Assistant: "Assistente",
  Realtor: "Corretor(a) de imóveis",
  "Content Creator": "Criador(a) de conteúdo",
  Consultant: "Consultor(a)",
  "Customer Support": "Atendimento ao cliente",
  Sales: "Vendas",
  Investor: "Investidor(a)",
  Student: "Estudante",
  Individual: "Pessoa física",
  "Clean up my existing emails": "Limpar meus e-mails atuais",
  "Manage my inbox better going forward":
    "Gerenciar melhor minha caixa de entrada daqui para frente",
  Both: "Ambos",
  Search: "Busca",
  Friend: "Amigo(a)",
  Other: "Outro",
};
