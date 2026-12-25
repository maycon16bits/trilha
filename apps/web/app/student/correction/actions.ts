"use server";

import { revalidatePath } from "next/cache";
import { redirect, RedirectType } from "next/navigation";
import { studentRequest } from "../session";
import { isCorrectionRequestId, readCorrectionChanges } from "./correction";

export type CorrectionState = { error?: string; unavailable?: boolean };

export async function submitCorrection(_: CorrectionState, form: FormData): Promise<CorrectionState> {
  const correctionRequestId = form.get("correctionRequestId");
  const changes = readCorrectionChanges(form);

  if (!isCorrectionRequestId(correctionRequestId) || !changes) {
    return { error: "Confira os valores de todos os campos solicitados." };
  }

  // A API usa o aluno do JWT e confere o ID, o prazo e a lista exata dos campos liberados.
  const response = await studentRequest("/student-applications/correction/submit", {
    method: "POST",
    body: JSON.stringify({ correctionRequestId, changes }),
  });
  const data = await response?.json().catch(() => null);

  if (response?.status === 409 || response?.status === 410) {
    return {
      error: "Esta solicitação mudou, foi concluída ou o prazo terminou. Consulte novamente a sua candidatura.",
      unavailable: true,
    };
  }
  if (response?.status === 429) {
    return { error: "Muitas tentativas. Aguarde um pouco antes de enviar novamente." };
  }
  if (response?.status === 400) {
    return {
      error: typeof data?.error?.message === "string"
        ? data.error.message
        : "Confira os dados informados e envie todos os campos solicitados.",
    };
  }
  if (!response?.ok || data?.approvalStatus !== "PENDING") {
    return { error: "Não foi possível confirmar o envio. Consulte o status da candidatura antes de tentar novamente." };
  }

  revalidatePath("/student", "layout");
  redirect("/student", RedirectType.replace);
}
