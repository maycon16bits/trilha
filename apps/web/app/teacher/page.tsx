import type { Metadata } from "next";
import { getTeacherSession } from "./session";
import { TeacherHome } from "./teacher-home";
import "./teacher-home.css";

export const metadata: Metadata = { title: "Área do professor | Trilha" };

export default async function TeacherPage() {
  const session = await getTeacherSession();
  return <TeacherHome {...session} />;
}
