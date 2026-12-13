'use client';
import * as React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { CalendarClock, Car, ClipboardCheck, RotateCcw, TriangleAlert, Wallet } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useStore } from '@/lib/store';
import { cn } from '@/lib/utils';

export function PlateWordmark() {
  // Generated logo (transparent PNG, ink-green wordmark) sits on a light chip so it reads on the dark rail.
  return (
    <span className="inline-flex rounded-lg bg-white px-3 py-2 shadow-sm ring-1 ring-black/25">
      <Image src="/assets/logo-wordmark.png" alt="saasAuto — location de véhicules" width={1420} height={310} className="h-9 w-auto" priority />
    </span>
  );
}

export function Plate({ immat, className }: { immat: string; className?: string }) {
  return (
    <span className={cn('inline-flex shrink-0 items-stretch overflow-hidden rounded bg-white ring-1 ring-ink/30', className)}>
      <span className="flex w-4 shrink-0 flex-col items-center justify-center bg-[#1d4e9e] text-[8px] font-bold leading-none text-white" aria-hidden><span>★</span><span>F</span></span>
      <span aria-hidden className="whitespace-nowrap px-2 py-0.5 font-plate text-sm font-semibold tracking-wider text-ink sm:text-base">{immat}</span>
      <span className="sr-only">Immatriculation {immat}</span>
    </span>
  );
}

function ResetControl() {
  const { reset } = useStore();
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button variant="ghost" className="w-full justify-start text-paper/80 hover:bg-white/10 hover:text-paper" onClick={() => setOpen(true)}>
        <RotateCcw aria-hidden /> Réinitialiser la démo
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Réinitialiser les données de démonstration ?</DialogTitle>
            <DialogDescription>
              Tous les véhicules, contrats, états des lieux signés et écritures financières enregistrés sur le
              serveur (base PostgreSQL partagée) seront effacés et remplacés par les données de démonstration d’origine.
              Cette action est irréversible : aucun retour en arrière n’est possible.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>Annuler, rien effacer</Button>
            <Button variant="danger" onClick={() => { reset(); setOpen(false); }}>
              Oui, tout réinitialiser
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  const { storageError } = useStore();
  const pathname = usePathname();
  const nav = [
    { href: '/', label: 'Aujourd’hui', icon: CalendarClock, active: pathname === '/' },
    { href: '/inspection', label: 'État des lieux', icon: ClipboardCheck, active: pathname.startsWith('/inspection') },
    { href: '/#echeances', label: 'Échéances', icon: TriangleAlert, active: false },
    { href: '/#flotte', label: 'Flotte', icon: Car, active: false },
    { href: '/#rentabilite', label: 'Rentabilité', icon: Wallet, active: false },
  ];
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[248px_1fr]">
      <aside className="bg-ink text-paper lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col">
        <div className="flex items-center justify-between gap-3 px-4 py-3 lg:block lg:px-5 lg:py-6">
          <div>
            <PlateWordmark />
            <p className="mt-2 hidden text-[13px] leading-snug text-paper/70 lg:block">
              Location courte &amp; moyenne durée<br />agence — comptoir &amp; cour
            </p>
          </div>
        </div>
        <nav aria-label="Navigation principale" className="flex flex-wrap gap-1 px-3 pb-3 lg:flex-col lg:px-3">
          {nav.map(item => (
            <Link
              key={item.href + item.label}
              href={item.href}
              aria-current={item.active ? 'page' : undefined}
              className={cn(
                'inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg px-3 text-sm font-bold focus-visible:outline-3 focus-visible:outline-brand-amber',
                item.active ? 'bg-brand-amber text-ink' : 'text-paper/85 hover:bg-white/10 hover:text-paper',
              )}
            >
              <item.icon aria-hidden className="size-4" /> {item.label}
            </Link>
          ))}
        </nav>
        <div className="mt-auto hidden border-t border-white/15 p-3 lg:block">
          <p className="px-2 pb-2 text-[11px] font-bold uppercase tracking-widest text-paper/50">Zone démo</p>
          <ResetControl />
        </div>
        <div className="px-3 pb-3 lg:hidden">
          <ResetControl />
        </div>
      </aside>
      <main className="min-w-0">
        {storageError && (
          <p role="alert" className="flex items-center gap-2 border-b-2 border-stamp bg-[#fdf1ec] px-4 py-3 font-bold text-stamp">
            <TriangleAlert aria-hidden className="size-5 shrink-0" /> {storageError}
          </p>
        )}
        {children}
      </main>
    </div>
  );
}
