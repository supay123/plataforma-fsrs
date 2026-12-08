import type { PlayerResult } from "./realtime-core";
import { invokeFunction } from "../../lib/api/functions";

/** Configuración del modo en vivo de una institución (GET/PUT `live-room/settings`). */
export interface LiveSettings {
  enabled: boolean;
  lag_warning_students: number;
  max_students: number;
  max_points: number;
  min_points: number;
  seconds_to_min_points: number;
}

export interface LiveSettingsResponse extends LiveSettings { college_id: string }

// Los mismos valores iniciales que tiene la BD (`college_live_settings`).
export const DEFAULT_LIVE_SETTINGS: LiveSettings = {
  enabled: false, lag_warning_students: 30, max_students: 60, max_points: 1000, min_points: 100, seconds_to_min_points: 120,
};

/** Admin: pasa `collegeId`. Anfitrión y estudiante reciben la de su propio colegio. */
export const getLiveSettings = (collegeId?: string) => invokeFunction<LiveSettingsResponse, Record<string, never>>(
  `live-room/settings${collegeId ? `?college_id=${encodeURIComponent(collegeId)}` : ""}`, {}, { method: "GET" },
);
export const saveLiveSettings = (collegeId: string, settings: Partial<LiveSettings>) =>
  invokeFunction<LiveSettingsResponse, Partial<LiveSettings> & { college_id: string }>("live-room/settings", { college_id: collegeId, ...settings }, { method: "PUT" });

export type RoomStatus = "lobby" | "question" | "closing" | "results" | "finished" | "closed";
export type AnswerOption = "A" | "B" | "C" | "D";
export const ANSWER_OPTIONS: readonly AnswerOption[] = ["A", "B", "C", "D"];

export interface RoomSummary {
  id: string; code: string; status: RoomStatus; topic_name: string;
  question_count: number; timer_seconds: number | null; allow_guests: boolean; current_position: number;
  question_started_at: string | null; max_students: number; lag_warning_students: number;
  started_at: string | null; finished_at: string | null; revealed_at: string | null;
}
/** Pregunta tal como la ve un estudiante: nunca trae la respuesta correcta. */
export interface LiveQuestion { position: number; statement: string; options: Record<AnswerOption, string> }
export interface AnswerCounts { position: number; answered: number; total_players: number; counts: Record<AnswerOption, number> }

export interface LiveTopic { topic_id: string; topic_name: string; question_count: number }
export interface RankingRow { position: number; display_name: string; is_guest: boolean; points: number }
/** Una fila del ranking al cerrar una pregunta: con el puesto que tenía antes de ella, para mostrar quién subió. */
export interface ResultRankingRow extends RankingRow { previous_position: number }
export interface FinalRankingRow extends RankingRow { correct_count: number }

/** Resultado de abrir una pregunta (empezar y "siguiente"). */
export interface OpenedQuestion { room: RoomSummary; question: LiveQuestion; answer_counts: AnswerCounts; server_now: string }
export interface ClosedQuestion {
  finished: boolean; position: number; correct_option: AnswerOption; explanation: string | null;
  answer_counts: AnswerCounts; ranking_top: RankingRow[] | null; final_ranking: FinalRankingRow[] | null;
}

export interface HostRoomState {
  role: "host"; server_now: string; room: RoomSummary;
  players: Array<{ player_id: string; display_name: string; is_guest: boolean; left: boolean }>;
  question: (LiveQuestion & { correct_option?: AnswerOption; explanation?: string | null }) | null;
  answer_counts: AnswerCounts | null; ranking: ResultRankingRow[] | null; final_ranking: FinalRankingRow[] | null;
}
export interface PlayerRoomState {
  role: "player"; server_now: string; room: RoomSummary; left: boolean;
  question: LiveQuestion | null; my_answer: AnswerOption | null;
  result: PlayerResult | null;
  final: { points: number; position: number } | null;
}
export type RoomState = HostRoomState | PlayerRoomState;

export interface SavedRanking { id: string; room_code: string; topic_name: string; question_count: number; timer_seconds: number | null; player_count: number; created_at: string }

const get = <T>(path: string) => invokeFunction<T, Record<string, never>>(`live-room/${path}`, {}, { method: "GET" });
const post = <T>(path: string, body: object = {}) => invokeFunction<T, object>(`live-room/${path}`, body);

/** Preguntas activas de cada tema de un curso del anfitrión, por id de tema. */
export const getQuestionCounts = (courseId: string) => get<{ counts: Record<string, number> }>(`question-counts?course_id=${encodeURIComponent(courseId)}`).then((response) => response.counts);
export const createRoom = (body: { topic_id: string; question_count?: number; timer_seconds?: number; allow_guests?: boolean }) => post<{ room: RoomSummary }>("rooms", body).then((response) => response.room);
export const getCurrentRoom = () => get<{ room: RoomSummary | null }>("rooms/current").then((response) => response.room);
export const getRoomState = (roomId: string) => get<RoomState>(`rooms/state?room_id=${encodeURIComponent(roomId)}`);
export const joinRoom = (code: string) => post<{ room: RoomSummary; rejoined: boolean }>("rooms/join", { code });
export const leaveRoom = (roomId: string) => post<{ status: "left" }>("rooms/leave", { room_id: roomId });
export const startRoom = (roomId: string) => post<OpenedQuestion>("rooms/start", { room_id: roomId });
export const submitAnswer = (roomId: string, position: number, selectedOption: AnswerOption) => post<{ status: "recorded" }>("rooms/answer", { room_id: roomId, position, selected_option: selectedOption });
export const closeQuestion = (roomId: string) => post<ClosedQuestion>("rooms/close-question", { room_id: roomId });
export const nextQuestion = (roomId: string) => post<OpenedQuestion>("rooms/next-question", { room_id: roomId });
export const revealFinal = (roomId: string) => post<{ status: "revealed" }>("rooms/reveal-final", { room_id: roomId });
export const removePlayer = (roomId: string, playerId: string) => post<{ status: "removed" }>("rooms/remove-player", { room_id: roomId, player_id: playerId });
export const closeActiveRooms = () => post<{ status: "closed"; closed: number }>("rooms/close-active");
export const closeRoom = (roomId: string) => post<{ status: "closed" }>("rooms/close", { room_id: roomId });
export const listSavedRankings = () => get<{ rankings: SavedRanking[] }>("rankings").then((response) => response.rankings);
export const getSavedRanking = (rankingId: string) => get<{ ranking: SavedRanking; entries: FinalRankingRow[] }>(`rankings/entries?id=${encodeURIComponent(rankingId)}`);
export const deleteSavedRanking = (rankingId: string) => invokeFunction<{ status: "deleted" }, Record<string, never>>(`live-room/rankings?id=${encodeURIComponent(rankingId)}`, {}, { method: "DELETE" });
