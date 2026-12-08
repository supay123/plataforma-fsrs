import { Field, Select } from "../../components/ui";
import type { FreeModeCatalogGroup } from "./api";
import type { TopicSelection } from "./topic-selection";


/** Grupo → curso → tema en cascada: cambiar uno vacía los siguientes. Lo usan el modo gratuito y las promociones. */
export function TopicCascadeSelects<TGroup extends FreeModeCatalogGroup>({ groups, value, onChange }: { groups: TGroup[]; value: TopicSelection; onChange: (selection: TopicSelection) => void }) {
  const group = groups.find((item) => item.id === value.groupId);
  const course = group?.courses.find((item) => item.id === value.courseId);
  return <>
    <Field label="Grupo">
      <Select value={value.groupId} disabled={!groups.length} onChange={(event) => onChange({ groupId: event.target.value, courseId: "", topicId: "" })}>
        <option value="">Selecciona un grupo</option>
        {groups.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
      </Select>
    </Field>
    <Field label="Curso">
      <Select value={value.courseId} disabled={!group} onChange={(event) => onChange({ ...value, courseId: event.target.value, topicId: "" })}>
        <option value="">Selecciona un curso</option>
        {group?.courses.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
      </Select>
    </Field>
    <Field label="Tema">
      <Select value={value.topicId} disabled={!course} onChange={(event) => onChange({ ...value, topicId: event.target.value })}>
        <option value="">Selecciona un tema</option>
        {course?.topics.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
      </Select>
    </Field>
  </>;
}
