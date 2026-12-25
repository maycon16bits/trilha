import { useLayoutEffect, useId, useRef, type ReactNode } from "react";

type Props = {
  title: string;
  children: ReactNode;
  busy?: boolean;
  onClose: () => void;
};

export function Drawer({ title, children, busy, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  return (
    <dialog
      className="drawer"
      ref={dialog}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
      onClick={(event) => {
        if (!busy && event.target === event.currentTarget) onClose();
      }}
    >
      <div className="drawer-content">
        <header className="drawer-heading">
          <button type="button" disabled={busy} onClick={onClose} aria-label="Fechar painel">
            ›
          </button>
          <h2 id={titleId}>{title}</h2>
        </header>
        <div className="drawer-body">{children}</div>
      </div>
    </dialog>
  );
}
