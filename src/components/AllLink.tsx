import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { OPENED_FROM } from '@/app/nav';

/**
 * cloud_51 T7 (A-260): THE link in words to the whole list where the section has no button in the bottom bar - «Усі книги ›»,
 * «Усі єпархії ›», «Усі цитати ›». A real link (one focus stop, role link), primary colour, weight 600, a 48 px target; it stands at the
 * right of its heading's row (`children`) and goes under it when the row is too narrow (320 px, 200 %), never cut. A tap = a normal step
 * (Back returns: `OPENED_FROM`, the list of books is a tab root), the list opens as if just opened (`reset`, src/app/nav.tsx useListEntry).
 */
export function AllLink({ to, label, testId, children }: { to: string; label: string; testId: string; children?: ReactNode }) {
  const navigate = useNavigate();
  return (
    <div className="all-row">
      {children}
      <a className="all-row__a" href={to} onClick={(e) => { e.preventDefault(); navigate(to, { state: { reset: Date.now(), ...OPENED_FROM } }); }} data-testid={testId}>{label}</a>
    </div>
  );
}
