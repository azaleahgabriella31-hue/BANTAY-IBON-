-- Migration 002: Storage Buckets and Ownership Policies
-- Ensures public read / admin write for bird-images and private owner-only access for bird-journal-uploads.

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'bird-journal-uploads',
  'bird-journal-uploads',
  false,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'text/plain']
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Public read bird-images" ON storage.objects;
CREATE POLICY "Public read bird-images"
  ON storage.objects FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'bird-images');

DROP POLICY IF EXISTS "Admin write bird-images" ON storage.objects;
CREATE POLICY "Admin write bird-images"
  ON storage.objects FOR ALL
  TO authenticated
  USING (
    bucket_id = 'bird-images'
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  )
  WITH CHECK (
    bucket_id = 'bird-images'
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  );

DROP POLICY IF EXISTS "Owner read bird-journal-uploads" ON storage.objects;
CREATE POLICY "Owner read bird-journal-uploads"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'bird-journal-uploads'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Owner insert bird-journal-uploads" ON storage.objects;
CREATE POLICY "Owner insert bird-journal-uploads"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'bird-journal-uploads'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Owner delete bird-journal-uploads" ON storage.objects;
CREATE POLICY "Owner delete bird-journal-uploads"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'bird-journal-uploads'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );
