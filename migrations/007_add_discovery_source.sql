-- Optional self-reported answer kept separately from the website entry point.
ALTER TABLE public.enquiries
  ADD COLUMN discovery_source TEXT,
  ADD CONSTRAINT enquiries_discovery_source_allowed
    CHECK (discovery_source IS NULL OR discovery_source IN (
      'instagram', 'youtube', 'web-search', 'recommendation', 'other-social', 'other'
    ));
