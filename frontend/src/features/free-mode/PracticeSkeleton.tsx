import { Skeleton } from "../../components/ui/skeleton";

/** Forma de la pregunta mientras se traen las preguntas. */
export function PracticeSkeleton() {
  return <div role="status" aria-busy="true" aria-label="Cargando" className="mx-auto grid max-w-2xl gap-5">
    <Skeleton height={12} rounded="full" className="bg-white/10!" />
    <Skeleton height={112} rounded="2xl" className="bg-white/10!" />
    {[0, 1, 2, 3].map((item) => <Skeleton key={item} height={56} rounded="xl" className="bg-white/10!" />)}
  </div>;
}
