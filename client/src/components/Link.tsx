import type { ReactNode } from 'react';

export function Link({ to, children, className }: { to: string; children: ReactNode; className?: string }) {
  return (
    <a
      href={to}
      className={className}
      onClick={(event) => {
        event.preventDefault();
        history.pushState(null, '', to);
        document.dispatchEvent(new Event('app:navigate'));
        window.scrollTo(0, 0);
      }}
    >
      {children}
    </a>
  );
}
