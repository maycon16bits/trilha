import type { ReactNode } from "react";
import { CoordinatorShell } from "../_coordinator/shell";

export default function CandidaturasLayout({ children }: { children: ReactNode }) {
  return <CoordinatorShell active="/candidaturas">{children}</CoordinatorShell>;
}
