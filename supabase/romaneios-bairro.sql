-- Coluna Bairro no romaneio (rodar uma vez no Supabase, antes ou logo depois do merge).
-- Sem ela, o app salva o lançamento sem o bairro (fallback) e a coluna aparece
-- pelo cadastro do cliente; com ela, o bairro do lançamento sincroniza entre os PCs.
alter table public.romaneios
  add column if not exists bairro text;
