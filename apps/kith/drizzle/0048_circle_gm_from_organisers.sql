-- Kith has two roles, GM and player (Jrvs, Dec 16): a circle is run by its GM,
-- its owner. A circle with no owner that was run only through its organiser
-- list gets its first organiser as GM, so no circle is left with nobody to run
-- it; only somebody who still has an account. The organiser rows stay, unread,
-- so nothing is lost. (Checked in production Dec 16: every circle already has
-- an owner and no organiser rows exist, so this is a safety net.)
UPDATE `circles` SET `owner_user_id` = (
	SELECT `user_id` FROM `circle_organisers` AS o
	WHERE o.`circle_id` = `circles`.`id`
		AND EXISTS (SELECT 1 FROM `users` AS u WHERE u.`discord_id` = o.`user_id`)
	ORDER BY o.`created_at`, o.`user_id`
	LIMIT 1
)
WHERE `owner_user_id` IS NULL
	AND EXISTS (
		SELECT 1 FROM `circle_organisers` AS o
		JOIN `users` AS u ON u.`discord_id` = o.`user_id`
		WHERE o.`circle_id` = `circles`.`id`
	);
