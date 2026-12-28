-- Optional IANA time zone, chosen by the client for consultation scheduling.
ALTER TABLE public.enquiries
  ADD COLUMN client_time_zone TEXT,
  ADD CONSTRAINT enquiries_client_time_zone_length
    CHECK (client_time_zone IS NULL OR char_length(client_time_zone) BETWEEN 1 AND 64);
