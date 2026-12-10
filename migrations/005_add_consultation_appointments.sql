-- Appointment dates and wall-clock times use Asia/Kolkata.
ALTER TABLE public.enquiries
  ADD COLUMN consultation_date DATE,
  ADD COLUMN consultation_time TIME(0) WITHOUT TIME ZONE,
  ADD CONSTRAINT enquiries_consultation_time_requires_date
    CHECK (consultation_time IS NULL OR consultation_date IS NOT NULL);
