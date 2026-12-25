import type { ReactNode } from "react";
import { CoordinatorShell } from "../_coordinator/shell";

export default function StudentApplicationsLayout({ children }: { children: ReactNode }) {
  return <CoordinatorShell active="/student-applications">{children}</CoordinatorShell>;
}
