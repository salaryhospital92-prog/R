-- التشكيل والتطويل كانا يصيران شرطات: «ألـمُنـى» ← al-m-n-a. يُحذفان أولاً ← almna.
create or replace function public.reseller_slugify(p_name text) returns text
language sql immutable set search_path = public as $$
  select case when length(s) >= 3 then left(s, 24) else 'shop' end
    from (select trim(both '-' from regexp_replace(regexp_replace(translate(
            replace(replace(replace(replace(replace(replace(replace(replace(
              regexp_replace(lower(trim(p_name)), U&'[\064B-\065F\0670\0640]', '', 'g'),
              'ث', 'th'), 'ج', 'j'), 'خ', 'kh'), 'ذ', 'dh'), 'ش', 'sh'), 'غ', 'gh'), 'ص', 's'), 'ض', 'd'),
            'طظعحاأإآبتدرزسفقكلمنهةويىؤئء', 'tzahaaiabtdrzsfqklmnhawyaway'),
          '[^a-z0-9]+', '-', 'g'), '-{2,}', '-', 'g')) as s) x
$$;
