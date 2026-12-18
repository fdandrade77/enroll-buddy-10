CREATE OR REPLACE FUNCTION public.enforce_public_enrollment_price()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE course_price numeric;
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' AND (auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin')) THEN
  SELECT valor_total INTO course_price FROM public.cursos WHERE id = NEW.curso_id AND ativo = true;
  IF NOT FOUND THEN RAISE EXCEPTION 'Curso indisponível'; END IF;
  NEW.valor_total := course_price;
 END IF;
 RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.enforce_public_enrollment_price() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER enforce_public_enrollment_price BEFORE INSERT ON public.matriculas FOR EACH ROW EXECUTE FUNCTION public.enforce_public_enrollment_price();

CREATE OR REPLACE FUNCTION public.is_active_seller()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT EXISTS (SELECT 1 FROM public.profiles p JOIN public.vendedores v ON v.user_id=p.user_id JOIN public.user_roles r ON r.user_id=p.user_id AND r.role='vendedor' WHERE p.user_id=auth.uid() AND p.ativo=true)
$$;
REVOKE ALL ON FUNCTION public.is_active_seller() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_active_seller() TO authenticated, service_role;

ALTER POLICY "Vendedores can view own matriculas" ON public.matriculas USING (public.is_active_seller() AND vendedor_id IN (SELECT id FROM public.vendedores WHERE user_id=auth.uid()));
ALTER POLICY "Vendedores view own comissoes" ON public.comissoes_parcelas USING (public.is_active_seller() AND vendedor_id IN (SELECT id FROM public.vendedores WHERE user_id=auth.uid()));
ALTER POLICY "Vendedores view materiais of active cursos" ON public.curso_materiais USING (public.is_active_seller() AND curso_id IN (SELECT id FROM public.cursos WHERE ativo=true));
ALTER POLICY "Authorized users read curso materials" ON storage.objects USING (bucket_id='curso-materiais' AND (public.has_role(auth.uid(),'admin') OR (public.is_active_seller() AND EXISTS (SELECT 1 FROM public.cursos c WHERE c.ativo AND c.id::text=(storage.foldername(name))[1]))));