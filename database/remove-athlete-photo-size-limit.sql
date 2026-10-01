-- Remove the storage bucket's 2 MB cap for athlete profile photos.
update storage.buckets
set file_size_limit = null
where id = 'athlete-photos';
