-- Rol Anfitrión (`host`): el usuario que dirige las salas del modo en vivo.
-- Va en su propia migración porque un valor nuevo de un enum no se puede usar
-- en la misma transacción que lo crea.

alter type public.app_user_role add value if not exists 'host';
