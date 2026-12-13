-- A campaign's words move into its `games` words entry (docs/CMS.md), so the
-- entry is the one copy and the dashboard's Table Page tab writes only there.
-- From now on a campaign that has an entry is read from the entry alone; one
-- with none still reads these columns, and the first save makes its entry from
-- them. The columns themselves are left as they are, for recovery.

-- A campaign with words in D1 and no entry gets one.
INSERT INTO `words` (`collection`, `slug`, `circle_id`, `data`, `position`, `updated_at`)
SELECT 'games', c.`id`, coalesce(c.`circle_id`, 'kith'),
  json_object(
    'title', c.`name`,
    'category', 'campaign',
    'tagline', c.`tagline`,
    -- D1's pitch is plain text, one line each: Markdown wants a blank line between.
    'pitch', replace(c.`pitch`, char(10), char(10) || char(10)),
    'hero', c.`hero_url`,
    'sound', c.`sound_url`
  ),
  0, unixepoch()
FROM `campaigns` c
WHERE (c.`tagline` IS NOT NULL OR c.`pitch` IS NOT NULL OR c.`hero_url` IS NOT NULL OR c.`sound_url` IS NOT NULL)
  AND NOT EXISTS (SELECT 1 FROM `words` w WHERE w.`collection` = 'games' AND w.`slug` = c.`id`);
--> statement-breakpoint
-- An entry that already exists takes D1's value wherever it says nothing itself.
UPDATE `words` SET `data` = json_set(`data`, '$.tagline', (SELECT `tagline` FROM `campaigns` WHERE `id` = `words`.`slug`))
WHERE `collection` = 'games'
  AND coalesce(trim(json_extract(`data`, '$.tagline')), '') = ''
  AND (SELECT `tagline` FROM `campaigns` WHERE `id` = `words`.`slug`) IS NOT NULL;
--> statement-breakpoint
UPDATE `words` SET `data` = json_set(`data`, '$.pitch', (SELECT replace(`pitch`, char(10), char(10) || char(10)) FROM `campaigns` WHERE `id` = `words`.`slug`))
WHERE `collection` = 'games'
  AND coalesce(json_extract(`data`, '$.pitch'), '') IN ('', '[]')
  AND (SELECT `pitch` FROM `campaigns` WHERE `id` = `words`.`slug`) IS NOT NULL;
--> statement-breakpoint
UPDATE `words` SET `data` = json_set(`data`, '$.hero', (SELECT `hero_url` FROM `campaigns` WHERE `id` = `words`.`slug`))
WHERE `collection` = 'games'
  AND coalesce(json_extract(`data`, '$.hero'), '') = ''
  AND (SELECT `hero_url` FROM `campaigns` WHERE `id` = `words`.`slug`) IS NOT NULL;
--> statement-breakpoint
UPDATE `words` SET `data` = json_set(`data`, '$.sound', (SELECT `sound_url` FROM `campaigns` WHERE `id` = `words`.`slug`))
WHERE `collection` = 'games'
  AND coalesce(json_extract(`data`, '$.sound'), '') = ''
  AND coalesce(json_extract(`data`, '$.sound_link'), '') = ''
  AND (SELECT `sound_url` FROM `campaigns` WHERE `id` = `words`.`slug`) IS NOT NULL;
