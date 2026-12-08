import { ChevronRight, Search } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Card, EmptyState } from "../../components/ui";
import { Skeleton } from "../../components/ui/skeleton";
import { normalizeSearch } from "../../lib/text";

const GRID_CLASS = "grid grid-cols-1 gap-4 @xl:grid-cols-2 @5xl:grid-cols-3";

export function CourseTilesSkeleton() {
  return <section className="grid grid-cols-1 gap-4">
    <Skeleton height={32} width="10rem" />
    <div className={GRID_CLASS}>{[0, 1, 2].map((item) => <Card key={item} className="h-[138px] p-4">
      <div className="flex items-center gap-3">
        <Skeleton height={44} width={44} rounded="xl" className="shrink-0" />
        <div className="grid min-w-0 flex-1 gap-2"><Skeleton height={20} width="60%" /><Skeleton height={14} width="80%" /></div>
      </div>
      <Skeleton className="mt-2" height={20} width="70%" />
      <Skeleton className="mt-3" height={6} rounded="full" />
    </Card>)}</div>
  </section>;
}

export function CourseTile({ to, name, description, index, detail, footer }: { to: string; name: string; description: string | null; index: number; detail?: string; footer?: ReactNode }) {
  return <Link to={to} className="block min-w-0 rounded-2xl">
    <Card className="h-full p-4 transition hover:border-primary active:translate-y-0.5">
      <div className="flex items-center gap-3">
        <span className={`type-heading grid h-11 w-11 shrink-0 place-items-center rounded-xl text-lg ${index % 2 ? "bg-secondary-soft text-secondary-text" : "bg-primary-soft text-primary-text"}`}>{name[0]}</span>
        <div className="min-w-0 flex-1">
          <h2 className="type-heading truncate text-lg">{name}</h2>
          {detail && <p className="truncate text-sm text-fg-muted">{detail}</p>}
        </div>
        <ChevronRight size={18} className="shrink-0 text-fg-faint" />
      </div>
      {description && <p className="mt-2 line-clamp-2 text-sm text-fg-muted">{description}</p>}
      {footer}
    </Card>
  </Link>;
}

/** Sección "Mis cursos": título con el total, buscador cuando hay muchos y la cuadrícula de cursos. */
export function MyCourses<Course extends { id: string; name: string }>({ courses, renderCourse }: { courses: Course[]; renderCourse: (course: Course, index: number) => ReactNode }) {
  const [query, setQuery] = useState("");
  const visible = courses.filter((course) => normalizeSearch(course.name).includes(normalizeSearch(query)));
  return <section className="grid grid-cols-1 gap-4">
    <div className="flex flex-wrap items-end justify-between gap-4">
      <h2 className="type-display text-2xl">Mis cursos <span className="type-body text-base text-fg-faint">({courses.length})</span></h2>
      {courses.length > 4 && <label className="relative block w-full @xl:max-w-xs">
        <span className="sr-only">Buscar curso</span>
        <Search size={18} aria-hidden className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-fg-faint" />
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar curso"
          className="w-full rounded-xl border-2 border-line-strong bg-sunken py-2.5 pr-4 pl-11 text-on-blocks placeholder:text-fg-faint focus:border-primary focus:outline-none" />
      </label>}
    </div>
    {!courses.length ? <EmptyState>No tienes cursos activos.</EmptyState>
      : visible.length ? <div className={GRID_CLASS}>{visible.map((course) => renderCourse(course, courses.indexOf(course)))}</div>
      : <p className="text-fg-muted">Ningún curso coincide con «{query}».</p>}
  </section>;
}
