-- Admit the 2027 exam months without invalidating any earlier enrollment.
-- Apply before deploying the 2027 enrollment form. No student rows are changed.
ALTER TABLE public.alumnos
  DROP CONSTRAINT alumnos_convocatoria_check,
  ADD CONSTRAINT alumnos_convocatoria_check
  CHECK (convocatoria IS NULL OR convocatoria IN
    ('Marzo', 'Abril', 'Junio', 'Julio', 'Septiembre', 'Diciembre'));
