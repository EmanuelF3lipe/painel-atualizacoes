-- Mudanças nestas tabelas chegam ao vivo em quem está com o painel aberto.
-- O Realtime respeita a RLS: só usuários autorizados recebem os eventos.
alter publication supabase_realtime add table
  public.instalacoes, public.clientes, public.versoes, public.sincronizacoes;
