-- Run as one statement in the ScLink database. Metadata only.
WITH expected(rel, cols) AS (VALUES
 ('migrations','id migration batch'),
 ('posts','id post_type status content created_at subject_code grade user_id'),
 ('post_comments','id post_id parent_id deleted_at'),
 ('post_images','post_id sort_order image_url'),
 ('announcements','id title content display_until'),
 ('seasonal_effect','id effect'),
 ('missions','id title mission_type is_active action_type start_at end_at target_count'),
 ('user_missions','user_id mission_id period_start progress target'),
 ('user_streaks','user_id current_streak last_active_date'),
 ('competitions','id title format season trophy room_size_1 room_size_2 room_size_3 cup_minutes cup_sch cup_beans cup_rules status description start_at end_at max_participants prizes'),
 ('competition_questions','competition_id archived_at'),
 ('competition_medals','competition_id badge_id medal'),
 ('competition_registrations','competition_id user_id status'),
 ('competition_submissions','id competition_id user_id status'),
 ('badges','id image_url'),
 ('grades','grade name'),
 ('subjects','code name'),
 ('grade_subjects','grade subject_code'),
 ('like_rewards','recipient day'),
 ('users','id status username'),
 ('user_profiles','user_id avatar full_name')
), checked AS (
 SELECT rel, to_regclass('public.'||rel) AS oid, cols FROM expected
), findings AS (
 SELECT rel, CASE
 WHEN oid IS NULL THEN 'MISSING TABLE'
 WHEN NOT has_table_privilege(oid,'SELECT') THEN 'CHECK SELECT GRANT'
 ELSE (SELECT 'MISSING COLUMNS: '||string_agg(col,', ')
       FROM unnest(string_to_array(cols,' ')) AS c(col)
       WHERE NOT EXISTS (SELECT FROM pg_attribute a
          WHERE a.attrelid=checked.oid AND a.attname=c.col AND NOT a.attisdropped))
 END AS result FROM checked
)
SELECT current_database() AS db, 'public' AS schema_name,
       has_schema_privilege('public','USAGE') AS schema_usage,
       (SELECT count(*) FROM pg_tables WHERE schemaname='public') AS tables,
       (SELECT string_agg(schemaname,', ') FROM pg_tables WHERE tablename='migrations') AS migration_schemas,
       coalesce(jsonb_object_agg(rel,result) FILTER (WHERE result IS NOT NULL),'{}'::jsonb) AS issues
FROM findings;
