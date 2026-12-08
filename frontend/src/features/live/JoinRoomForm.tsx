import { useMutation } from "@tanstack/react-query";
import { Card } from "../../components/ui";
import { useCurtain } from "../../components/ui/curtain-context";
import { joinRoom, type RoomSummary } from "./api";
import { RoomCodeForm } from "./RoomCodeForm";
import { useJoinProblem } from "./use-join-problem";

/** El estudiante entra a una sala con su código. */
export function JoinRoomForm({ onJoined, onAlreadyInRoom }: { onJoined: (room: RoomSummary) => void; onAlreadyInRoom: () => void }) {
  const explain = useJoinProblem();
  const join = useMutation({
    mutationFn: (code: string) => joinRoom(code),
    onSuccess: ({ room }) => onJoined(room),
    onError: async (error) => { if (await explain(error) === "already_in_other_room") onAlreadyInRoom(); },
  });
  useCurtain(join.isPending);

  return <div className="mx-auto grid max-w-md gap-6 py-10">
    <Card><RoomCodeForm pending={join.isPending} onSubmit={(code) => join.mutate(code)} /></Card>
  </div>;
}
