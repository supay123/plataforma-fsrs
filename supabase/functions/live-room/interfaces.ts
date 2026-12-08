export interface SaveLiveSettingsBody {
  college_id?: unknown;
  enabled?: unknown;
  lag_warning_students?: unknown;
  max_students?: unknown;
  max_points?: unknown;
  min_points?: unknown;
  seconds_to_min_points?: unknown;
}

export interface CreateRoomBody {
  topic_id?: unknown;
  question_count?: unknown;
  timer_seconds?: unknown;
  allow_guests?: unknown;
}

/** Cuerpo de los endpoints que actúan sobre una sala. */
export interface RoomActionBody {
  room_id?: unknown;
}

export interface RemovePlayerBody extends RoomActionBody {
  player_id?: unknown;
}

export interface JoinRoomBody {
  code?: unknown;
}

export interface SubmitAnswerBody extends RoomActionBody {
  position?: unknown;
  selected_option?: unknown;
}
