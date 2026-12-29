import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';

interface Props {
  title: string;
  submitLabel: string;
  danger?: boolean;
  onSubmit: () => void;
  onClose: () => void;
  children: ReactNode;
}

export function Dialog({ title, submitLabel, danger = false, onSubmit, onClose, children }: Props) {
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    const previous = document.activeElement;
    form.current?.querySelector<HTMLElement>('input, select, button')?.focus();
    return () => {
      if (previous instanceof HTMLElement) previous.focus();
    };
  }, []);

  return (
    <div
      className="backdrop"
      onClick={(event) => event.target === event.currentTarget && onClose()}
      onKeyDown={(event) => event.key === 'Escape' && onClose()}
    >
      <form
        ref={form}
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit();
        }}
      >
        <h2>{title}</h2>
        {children}
        <div className="dialog-actions">
          <button type="button" className="button quiet" onClick={onClose}>
            Abbrechen
          </button>
          <button type="submit" className={danger ? 'button danger' : 'button'}>
            {submitLabel}
          </button>
        </div>
      </form>
    </div>
  );
}
