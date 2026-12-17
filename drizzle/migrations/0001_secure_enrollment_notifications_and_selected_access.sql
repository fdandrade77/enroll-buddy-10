CREATE TABLE public.matricula_notification_jobs (
 matricula_id uuid PRIMARY KEY REFERENCES public.matriculas(id) ON DELETE CASCADE,
 token uuid NOT NULL DEFAULT gen_random_uuid(),
 expires_at timestamptz NOT NULL DEFAULT (now() + interval '1 hour')
);
ALTER TABLE public.matricula_notification_jobs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.matricula_notification_jobs FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.matricula_notification_jobs TO service_role;
CREATE OR REPLACE FUNCTION public.notify_matricula_webhook() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE job_token uuid; request_id bigint;
BEGIN
 INSERT INTO public.matricula_notification_jobs(matricula_id) VALUES(NEW.id) RETURNING token INTO job_token;
 SELECT net.http_post(
  url := 'https://jjxjuqtdaphmoscntzqc.supabase.co/functions/v1/notify-matricula',
  body := jsonb_build_object('record', jsonb_build_object('id', NEW.id)),
  headers := jsonb_build_object('Content-Type','application/json','x-notification-token',job_token::text)
 ) INTO request_id;
 RETURN NEW;
EXCEPTION WHEN OTHERS THEN
 RAISE WARNING 'Enrollment notification scheduling failed';
 RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.notify_matricula_webhook() FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT (_user_id = auth.uid() OR auth.role() = 'service_role') AND EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid,public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid,public.app_role) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.protect_initial_enrollment_status() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' THEN
  IF auth.uid() IS NULL THEN NEW.status := 'nao_pago';
  ELSIF NOT public.has_role(auth.uid(),'admin') THEN NEW.status := 'nao_pago';
  END IF;
 END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER protect_initial_enrollment_status BEFORE INSERT ON public.matriculas FOR EACH ROW EXECUTE FUNCTION public.protect_initial_enrollment_status();
DROP POLICY "Authenticated can list curso-materiais" ON storage.objects;
CREATE POLICY "Authorized users read curso materials" ON storage.objects FOR SELECT TO authenticated USING (
 bucket_id = 'curso-materiais' AND (
 public.has_role(auth.uid(),'admin') OR (
 public.has_role(auth.uid(),'vendedor') AND EXISTS (
 SELECT 1 FROM public.cursos c WHERE c.ativo AND c.id::text = (storage.foldername(name))[1]
 )
 )
 )
);