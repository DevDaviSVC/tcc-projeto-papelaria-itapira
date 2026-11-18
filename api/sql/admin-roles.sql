-- Procedimento controlado, executado uma vez ANTES de publicar a API com papéis.
-- Não altera username, senha/hash, id ou created_at das contas existentes.
-- Se há exatamente uma conta, ela se torna OWNER automaticamente.
-- Se há várias contas sem OWNER, preencha o ID do proprietário abaixo.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
-- SET LOCAL app.owner_id = 'ID_DO_ADMINISTRADOR_EXISTENTE';
LOCK TABLE public.admins IN ACCESS EXCLUSIVE MODE;

ALTER TABLE public.admins ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'ADMIN';
ALTER TABLE public.admins ALTER COLUMN role SET DEFAULT 'ADMIN';
ALTER TABLE public.admins ALTER COLUMN role SET NOT NULL;

DO $$
DECLARE
    owner_count integer;
    admin_count integer;
    owner_id integer;
BEGIN
    IF EXISTS (SELECT 1 FROM public.admins WHERE role NOT IN ('OWNER', 'ADMIN')) THEN
        RAISE EXCEPTION 'Papel administrativo inválido; revise antes de continuar';
    END IF;
    SELECT count(*) INTO owner_count FROM public.admins WHERE role = 'OWNER';
    IF owner_count > 1 THEN
        RAISE EXCEPTION 'Há mais de um OWNER; revise antes de continuar';
    END IF;
    IF owner_count = 0 THEN
        SELECT count(*) INTO admin_count FROM public.admins;
        owner_id := NULLIF(current_setting('app.owner_id', true), '')::integer;
        IF owner_id IS NULL AND admin_count = 1 THEN
            SELECT id INTO owner_id FROM public.admins;
        END IF;
        IF owner_id IS NULL THEN
            RAISE EXCEPTION 'Defina app.owner_id com o ID do proprietário existente';
        END IF;
        UPDATE public.admins SET role = 'OWNER' WHERE id = owner_id;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'Administrador escolhido não existe';
        END IF;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.admins'::regclass AND conname = 'admins_role_check') THEN
        ALTER TABLE public.admins ADD CONSTRAINT admins_role_check CHECK (role IN ('OWNER', 'ADMIN'));
    END IF;
END $$;

-- Impede dois OWNERs, inclusive em operações SQL concorrentes.
CREATE UNIQUE INDEX IF NOT EXISTS admins_single_owner_idx ON public.admins (role) WHERE role = 'OWNER';
COMMIT;
