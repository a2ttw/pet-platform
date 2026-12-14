import { useEffect, type ReactNode } from 'react';

export function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [onClose]);

  return (
    <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal form-modal" role="dialog" aria-modal="true" aria-labelledby="form-modal-title">
        <button className="modal-close" type="button" onClick={onClose} aria-label="Закрыть окно">×</button>
        <h2 id="form-modal-title">{title}</h2>
        {children}
      </div>
    </div>
  );
}
