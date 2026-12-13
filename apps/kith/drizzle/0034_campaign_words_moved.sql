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
    -- D1's pitch is plain text, one line each: Markdown wants a blank line between
    -- (each run of line breaks becomes one, as the page read it).
    'pitch', replace(replace(replace(replace(replace(c.`pitch`, char(13), ''), char(10), char(10) || char(10)), char(10) || char(10) || char(10) || char(10), char(10) || char(10)), char(10) || char(10) || char(10) || char(10), char(10) || char(10)), char(10) || char(10) || char(10), char(10) || char(10)),
    'hero', c.`hero_url`,
    'sound', c.`sound_url`
  ),
  0, unixepoch()
FROM `campaigns` c
WHERE (c.`tagline` IS NOT NULL OR c.`pitch` IS NOT NULL OR c.`hero_url` IS NOT NULL OR c.`sound_url` IS NOT NULL)
  AND NOT EXISTS (SELECT 1 FROM `words` w WHERE w.`collection` = 'games' AND w.`slug` = c.`id`);
--> statement-breakpoint
-- An existing campaign entry (never a board game's under the same slug) takes
-- D1's value wherever it says nothing itself, as the page read it: a blank
-- tagline, a pitch with no words in it, a file field with no file it can serve
-- (an https link, a /media/ path, or an EmDash file).
UPDATE `words` SET `data` = json_set(`data`, '$.tagline', (SELECT `tagline` FROM `campaigns` WHERE `id` = `words`.`slug`))
WHERE `collection` = 'games' AND coalesce(json_extract(`data`, '$.category'), 'campaign') <> 'board_game'
  AND coalesce(trim(json_extract(`data`, '$.tagline')), '') = ''
  AND (SELECT `tagline` FROM `campaigns` WHERE `id` = `words`.`slug`) IS NOT NULL;
--> statement-breakpoint
UPDATE `words` SET `data` = json_set(`data`, '$.pitch', (SELECT replace(replace(replace(replace(replace(`pitch`, char(13), ''), char(10), char(10) || char(10)), char(10) || char(10) || char(10) || char(10), char(10) || char(10)), char(10) || char(10) || char(10) || char(10), char(10) || char(10)), char(10) || char(10) || char(10), char(10) || char(10)) FROM `campaigns` WHERE `id` = `words`.`slug`))
WHERE `collection` = 'games' AND coalesce(json_extract(`data`, '$.category'), 'campaign') <> 'board_game'
  AND (CASE json_type(`data`, '$.pitch')
    WHEN 'text' THEN trim(json_extract(`data`, '$.pitch')) = ''
    WHEN 'array' THEN NOT EXISTS (
      SELECT 1 FROM json_tree(`words`.`data`, '$.pitch') t WHERE t.`key` = 'text' AND t.`type` = 'text' AND trim(t.`atom`) <> ''
    )
    ELSE 1 END)
  AND (SELECT `pitch` FROM `campaigns` WHERE `id` = `words`.`slug`) IS NOT NULL;
--> statement-breakpoint
UPDATE `words` SET `data` = json_set(`data`, '$.hero', (SELECT `hero_url` FROM `campaigns` WHERE `id` = `words`.`slug`))
WHERE `collection` = 'games' AND coalesce(json_extract(`data`, '$.category'), 'campaign') <> 'board_game'
  AND (CASE json_type(`data`, '$.hero')
      WHEN 'text' THEN NOT (json_extract(`data`, '$.hero') GLOB 'https://?*' OR json_extract(`data`, '$.hero') GLOB '/media/?*')
      WHEN 'object' THEN NOT (
        coalesce(json_extract(`data`, '$.hero.src'), '') GLOB 'https://?*'
        OR coalesce(json_extract(`data`, '$.hero.src'), '') GLOB '/_emdash/api/media/file/?*'
        OR coalesce(json_extract(`data`, '$.hero.src'), '') GLOB 'http*://*/_emdash/api/media/file/?*'
        OR coalesce(json_extract(`data`, '$.hero.meta.storageKey'), '') <> ''
      )
      ELSE 1 END)
  AND (SELECT `hero_url` FROM `campaigns` WHERE `id` = `words`.`slug`) IS NOT NULL;
--> statement-breakpoint
UPDATE `words` SET `data` = json_remove(json_set(`data`, '$.sound', (SELECT `sound_url` FROM `campaigns` WHERE `id` = `words`.`slug`)), '$.sound_link')
WHERE `collection` = 'games' AND coalesce(json_extract(`data`, '$.category'), 'campaign') <> 'board_game'
  AND (CASE json_type(`data`, '$.sound')
      WHEN 'text' THEN NOT (json_extract(`data`, '$.sound') GLOB 'https://?*' OR json_extract(`data`, '$.sound') GLOB '/media/?*')
      WHEN 'object' THEN NOT (
        coalesce(json_extract(`data`, '$.sound.src'), '') GLOB 'https://?*'
        OR coalesce(json_extract(`data`, '$.sound.src'), '') GLOB '/_emdash/api/media/file/?*'
        OR coalesce(json_extract(`data`, '$.sound.src'), '') GLOB 'http*://*/_emdash/api/media/file/?*'
        OR coalesce(json_extract(`data`, '$.sound.meta.storageKey'), '') <> ''
      )
      ELSE 1 END)
  AND coalesce(trim(json_extract(`data`, '$.sound_link')), '') = ''
  AND (SELECT `sound_url` FROM `campaigns` WHERE `id` = `words`.`slug`) IS NOT NULL;
