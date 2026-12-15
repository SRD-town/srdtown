-- Kith keeps no Discord token: the pair a sign-in before the kit's stored is
-- blanked, keeping only the row an old cookie is swapped on. The expiry is
-- pushed past any refresh, so the Worker this release replaces never asks
-- Discord with a blank token while it is still serving. The table is dropped
-- in a later release.
UPDATE `discord_tokens` SET `access_token` = '', `refresh_token` = '', `expires_at` = 4102444800;
