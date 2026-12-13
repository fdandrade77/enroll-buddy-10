DROP POLICY IF EXISTS "Anyone can view cursos" ON public.cursos;
CREATE POLICY "Public can view active cursos" ON public.cursos FOR SELECT TO anon USING (ativo = true);
CREATE POLICY "Authenticated view active cursos or admin all" ON public.cursos FOR SELECT TO authenticated
USING (ativo = true OR (select public.has_role((select auth.uid()), 'admin'::app_role)));

DROP POLICY IF EXISTS "Authenticated users can view curso_materiais" ON public.curso_materiais;
CREATE POLICY "Vendedores view materiais of active cursos" ON public.curso_materiais FOR SELECT TO authenticated
USING (
  (select public.has_role((select auth.uid()), 'vendedor'::app_role))
  AND curso_id IN (SELECT id FROM public.cursos WHERE ativo = true)
);