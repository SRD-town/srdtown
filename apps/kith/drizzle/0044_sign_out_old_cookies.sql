-- Every old cookie swapped for a kit session is marked signed out, so signing
-- out no longer has to mark them one by one: a release before #206, should one
-- ever be rolled back to, swaps none of them for a session again. The release
-- this one replaces already swaps none. The table is dropped in a later release.
UPDATE `retired_session_cookies` SET `signed_out` = 1;
