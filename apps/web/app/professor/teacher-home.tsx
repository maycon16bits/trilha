"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useTransition, type MouseEvent } from "react";
import { useFormStatus } from "react-dom";
import { logout } from "../actions";
import { Brand } from "../brand";
import { formatPhone } from "../format-phone";
import type { TeacherProfile, TeacherSession } from "./session";

const icons = {
  cap: "m2 9 10-5 10 5-10 5L2 9Zm4 2v5c3 3 9 3 12 0v-5m4-2v7",
  exit: "M10 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h5m6-13 5 5-5 5m5-5H9",
  menu: "M3 6h18M3 12h18M3 18h18",
  close: "M6 6l12 12M18 6 6 18",
  right: "m9 6 6 6-6 6",
  down: "m6 9 6 6 6-6",
};

function Icon({ name, size = 19 }: { name: keyof typeof icons; size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round">
      <path d={icons[name]} />
    </svg>
  );
}

function SignOutButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending}>
      <Icon name="exit" />{pending ? "Saindo…" : "Sair"}
    </button>
  );
}

function TeacherNavigation({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <>
      <p>Área do professor</p>
      <nav aria-label="Menu principal">
        <Link href="/professor" prefetch={false} aria-current="page" onClick={onNavigate}>
          <Icon name="cap" />Minhas turmas
        </Link>
      </nav>
      <form action={logout}><SignOutButton /></form>
    </>
  );
}

function closeOnBackdrop(event: MouseEvent<HTMLDialogElement>) {
  if (event.target === event.currentTarget) event.currentTarget.close();
}

function MobileMenu() {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <div className="teacher-mobile">
      <button type="button" aria-label="Abrir menu" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
        <Icon name="menu" size={23} />
      </button>
      <dialog ref={dialog} aria-label="Menu do professor" onClick={closeOnBackdrop}>
        <div className="teacher-sidebar">
          <header>
            <Brand />
            <button type="button" aria-label="Fechar menu" onClick={() => dialog.current?.close()}>
              <Icon name="close" />
            </button>
          </header>
          <TeacherNavigation onNavigate={() => dialog.current?.close()} />
        </div>
      </dialog>
    </div>
  );
}

function ProfileMenu({ profile }: { profile: TeacherProfile }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const initials = profile.name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
  const avatar = <span className="teacher-avatar" aria-hidden="true">{initials}</span>;

  return (
    <>
      <button className="teacher-identity" type="button" aria-haspopup="dialog"
        aria-label={"Minha conta, " + profile.name + ", professor"} onClick={() => dialog.current?.showModal()}>
        {avatar}
        <span>{profile.name}<small>Professor</small></span>
        <Icon name="down" size={16} />
      </button>
      <dialog className="teacher-account" ref={dialog} aria-labelledby="account-title" onClick={closeOnBackdrop}>
        <div>
          <header>
            <h2 id="account-title">Minha conta</h2>
            <button type="button" aria-label="Fechar perfil" onClick={() => dialog.current?.close()}>
              <Icon name="close" />
            </button>
          </header>
          <div className="teacher-person">
            {avatar}
            <div><strong>{profile.name}</strong><p>Professor</p></div>
          </div>
          <dl className="detail-grid">
            <div><dt>E-mail</dt><dd>{profile.email}</dd></div>
            <div><dt>Telefone</dt><dd>{formatPhone(profile.phone)}</dd></div>
          </dl>
          <form action={logout}><SignOutButton /></form>
        </div>
      </dialog>
    </>
  );
}

export function TeacherHome({ profile, error, remainingMs }: TeacherSession) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();

  useEffect(() => {
    // Ao vencer o prazo, consulte a sessão atual. Outra aba pode ter renovado ou encerrado o acesso.
    const timer = window.setTimeout(() => router.refresh(), remainingMs);
    function onVisible() {
      if (document.visibilityState === "visible") router.refresh();
    }
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [remainingMs, router]);

  return (
    <div className="layout teacher-home">
      <aside className="teacher-sidebar">
        <Brand />
        <TeacherNavigation />
      </aside>
      <div className="workspace">
        <header className="teacher-top">
          <div className="teacher-trail">
            <MobileMenu />
            <span>Professor</span>
            <Icon name="right" size={15} />
            <strong>Minhas turmas</strong>
          </div>
          {profile && <ProfileMenu profile={profile} />}
        </header>
        <main className="dashboard">
          <p className="overline">Área do professor</p>
          <h1>Minhas turmas</h1>
          {profile ? (
            <>
              <p className="intro">Olá, {profile.name}!</p>
              <section className="panel teacher-empty">
                <span><Icon name="cap" size={21} /></span>
                <h2>Suas turmas aparecerão aqui</h2>
                <p>Em breve você poderá consultar as disciplinas que leciona em cada turma.</p>
              </section>
            </>
          ) : (
            <section className="panel teacher-error">
              <p role="alert">{error}</p>
              <button type="button" disabled={refreshing} onClick={() => startRefresh(() => router.refresh())}>
                {refreshing ? "Carregando…" : "Tentar novamente"}
              </button>
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
