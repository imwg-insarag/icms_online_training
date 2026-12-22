-- scripts/add-languages-pt-tr-zh-ja-ko-ru.sql
-- Allow the seven added interface languages (incl. Arabic) in profiles.preferred_language.
-- Safe to run more than once. Works whether the column is plain text with a
-- CHECK constraint, or a Postgres enum type.
--
-- Course content needs no schema change: titles, slide blocks, quiz and exam
-- questions are JSONB objects ({ "en": ..., "es": ... }) and simply gain
-- "pt", "tr", "zh", "ja", "ko", "ru", "ar" keys. Missing keys fall back to English.

DO $$
DECLARE
  col_type text;
  con record;
  lang text;
BEGIN
  SELECT format_type(a.atttypid, a.atttypmod)
    INTO col_type
    FROM pg_attribute a
   WHERE a.attrelid = 'public.profiles'::regclass
     AND a.attname = 'preferred_language'
     AND NOT a.attisdropped;

  IF col_type IS NULL THEN
    RAISE NOTICE 'profiles.preferred_language not found — nothing to do';
    RETURN;
  END IF;

  IF EXISTS (SELECT 1 FROM pg_type t WHERE t.typname = col_type AND t.typtype = 'e') THEN
    -- Enum column: add the missing values.
    FOREACH lang IN ARRAY ARRAY['pt','tr','zh','ja','ko','ru','ar'] LOOP
      EXECUTE format('ALTER TYPE %I ADD VALUE IF NOT EXISTS %L', col_type, lang);
    END LOOP;
  ELSE
    -- Text column: replace any CHECK constraint that mentions the column.
    FOR con IN
      SELECT conname
        FROM pg_constraint
       WHERE conrelid = 'public.profiles'::regclass
         AND contype = 'c'
         AND pg_get_constraintdef(oid) ILIKE '%preferred_language%'
    LOOP
      EXECUTE format('ALTER TABLE public.profiles DROP CONSTRAINT %I', con.conname);
    END LOOP;

    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_preferred_language_check
      CHECK (preferred_language IN ('en','es','pt','tr','zh','ja','ko','ru','ar'));
  END IF;
END $$;
