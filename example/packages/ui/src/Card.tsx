import type { ReactNode } from 'react';

export function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <article className="card">
      <h3 className="card-title">{title}</h3>
      <div className="card-body">{children}</div>
    </article>
  );
}
