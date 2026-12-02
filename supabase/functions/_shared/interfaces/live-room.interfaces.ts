/** Configuración del modo en vivo de una institución. */
export interface LiveSettings {
  enabled: boolean;
  lag_warning_students: number;
  max_students: number;
  max_points: number;
  min_points: number;
  seconds_to_min_points: number;
}

export interface LiveSettingsResponse extends LiveSettings {
  college_id: string;
}
