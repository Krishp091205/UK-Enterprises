-- Enforce upload size and type limits at the storage layer.
update storage.buckets set file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg','image/png','image/webp'] where id = 'stone-photos';
update storage.buckets set file_size_limit = 10485760,
  allowed_mime_types = array['application/pdf'] where id = 'certificates';
