-- Closing a session records the outstanding amounts for its active LN students.
-- No data backfill. Reopening or re-closing a session never subtracts or adds twice.
CREATE FUNCTION public.bigboy_cobrar_licencia_al_finalizar()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  UPDATE public.alumnos AS a
  SET precio = CASE WHEN a.precio > 0 THEN a.precio ELSE NEW.precio END,
      pagado = GREATEST(a.pagado, CASE WHEN a.precio > 0 THEN a.precio ELSE NEW.precio END),
      estado_pago = 'Pagado'
  WHERE a.curso = 'LN'
    AND a.activo IS DISTINCT FROM false
    AND EXISTS (
      SELECT 1 FROM public.licencia_alumnos AS la
      WHERE la.licencia_id = NEW.id AND la.alumno_id = a.id
    );

  UPDATE public.licencia_alumnos AS la
  SET pagado = true
  WHERE la.licencia_id = NEW.id
    AND NOT la.pagado
    AND EXISTS (
      SELECT 1 FROM public.alumnos AS a
      WHERE a.id = la.alumno_id
        AND a.curso = 'LN'
        AND a.activo IS DISTINCT FROM false
        AND a.estado_pago = 'Pagado'
        AND a.pagado >= a.precio
    );
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.bigboy_cobrar_licencia_al_finalizar() FROM PUBLIC;

CREATE TRIGGER bigboy_cobrar_licencia_al_finalizar
AFTER UPDATE OF finalizada ON public.licencias_navegacion
FOR EACH ROW
WHEN (OLD.finalizada IS FALSE AND NEW.finalizada IS TRUE)
EXECUTE FUNCTION public.bigboy_cobrar_licencia_al_finalizar();
