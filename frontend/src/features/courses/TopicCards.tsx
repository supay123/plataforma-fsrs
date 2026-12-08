import { Lock } from "lucide-react";
import type { ReactNode } from "react";
import { Card } from "../../components/ui";
import { Skeleton } from "../../components/ui/skeleton";

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV", "XVI", "XVII", "XVIII", "XIX", "XX"];

/** El título que abre el tema cubre toda la tarjeta: se le da esta clase al enlace o botón. */
export const TOPIC_ACTION_CLASS = "after:absolute after:inset-0 after:rounded-2xl";

export function TopicGrid({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 gap-3 @4xl:grid-cols-3 @4xl:gap-4">{children}</div>;
}

export function BlockedBadge() {
  return <span className="inline-flex items-center gap-1 rounded-lg bg-sunken px-2 py-1 text-xs font-semibold text-fg-muted"><Lock size={12} />Bloqueado</span>;
}

export function TopicCard({ index, badge, title, children, extra, className, disabled }: { index: number; badge?: ReactNode; title: ReactNode; children: ReactNode; extra?: ReactNode; className?: string; disabled?: boolean }) {
  return <Card aria-disabled={disabled || undefined} className={`flex min-h-44 min-w-0 flex-col gap-4 p-4 transition @xl:p-5 ${className ?? ""}`}>
    <div className="flex items-start justify-between gap-3">
      <span aria-hidden className="type-display text-3xl leading-none text-secondary-text">{ROMAN[index] ?? index + 1}</span>
      {badge}
    </div>
    {extra}
    <h2 className="type-heading mt-auto text-lg leading-snug">{title}</h2>
    <div>{children}</div>
  </Card>;
}

export function CourseTopicsSkeleton() {
  return <div role="status" aria-busy="true" aria-label="Cargando" className="grid grid-cols-[minmax(0,1fr)] gap-6">
    <Skeleton height={20} width="7rem" />
    <div>
      <Skeleton height={40} width="14rem" />
      <Skeleton className="mt-1" height={24} width="min(20rem, 100%)" />
    </div>
    <Skeleton className="h-[88px]! @xl:h-[68px]!" rounded="2xl" />
    <TopicGrid>{[0, 1, 2, 3, 4, 5].map((item) => <Card key={item} className="flex h-[255px] min-w-0 @xl:h-[230px] flex-col gap-4 p-4 @xl:p-5">
      <div className="flex items-start justify-between gap-3"><Skeleton height={30} width={28} /><Skeleton height={28} width={28} rounded="full" /></div>
      <Skeleton height={24} width="40%" />
      <Skeleton className="mt-auto" height={24} width="75%" />
      <div><Skeleton height={6} rounded="full" /><Skeleton className="mt-2" height={20} width="50%" /></div>
    </Card>)}</TopicGrid>
  </div>;
}
