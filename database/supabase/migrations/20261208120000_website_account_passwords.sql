-- "Create an account": the password of each website account, AES-256-GCM encrypted by the server with ENCRYPTION_KEY
-- (base64(iv | auth tag | data)), so a generated unique password can be reused and shown in Account → Storage → Accounts.

begin;

alter table public.website_accounts
  add column if not exists password_ciphertext text;

commit;
