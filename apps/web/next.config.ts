import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Links antigos continuam válidos, inclusive convites com o token no fragmento da URL.
  async rewrites() {
    return [
      { source: "/candidaturas", destination: "/student-applications" },
      { source: "/convites-docentes", destination: "/teacher-invitations" },
      { source: "/convite", destination: "/invitation" },
      { source: "/convite/professor", destination: "/invitation/teacher" },
      { source: "/aluno", destination: "/student" },
      { source: "/aluno/correcao", destination: "/student/correction" },
      { source: "/professor", destination: "/teacher" },
    ];
  },
};

export default nextConfig;
