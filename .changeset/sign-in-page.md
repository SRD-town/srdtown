---
"@kithtown/ui": minor
---

`st-sign-in`, the one sign-in page every site shows: sign in, create an account, forgot and reset password and confirm an email against `createAuth`'s routes, with Continue with Discord and Continue with Google beside the email form (`methods`). It draws its form in the page so password managers save it (`@kithtown/ui/sign-in.css` is its look), goes to the address's `?to=` after any sign-in (never off the site), and on a central site names the sibling it signs visitors in for (`sites`, picked by `?site=`). React, Vue, Astro and Svelte wrappers as for every element.
