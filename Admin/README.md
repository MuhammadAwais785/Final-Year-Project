# Silent Screen Admin

Approved staff use this React and Vite portal to manage the bilingual word database through Express and Supabase. Metro, the phone and the parent login are independent.

## 1. Prepare Supabase

For an existing database, open the Supabase SQL Editor as the database owner and run [admin-access.sql](../backend/supabase/admin-access.sql) once. It creates two admin tables, the session invalidation trigger and the one-time code function. The trigger is replaced only on the admin accounts table. The [full schema](../backend/supabase/schema.sql) already includes these definitions for a fresh installation.

In a separate query, replace the example address with an inbox you control. Run this once for the first administrator. This step grants access to whoever controls that inbox.

```sql
insert into public.admin_accounts (email, role)
values (lower(trim('your-email@example.com')), 'admin')
on conflict (email) do nothing
returning email, role, active;
```

A new row starts with no password. An existing account keeps its role, password and status. For a second person, use their own address and the role `reviewer` if they only need to review words. Users cannot register themselves or promote a parent account in the portal.

**Upgrading from Phase 1** — Run [admin-words.sql](../backend/supabase/admin-words.sql) in the same Supabase SQL Editor. This migration adds the word library, audio and revision history. Existing accounts are preserved. Skip this migration if you just installed the updated full schema. Update the Admin dependencies with `npm ci` on a fresh checkout or after pulling the new lockfile. Restart the API and Admin development server after pulling.

## 2. Start the two services

Use Node.js 22.12 or later. On a fresh checkout run `npm ci` once in each directory before starting it. Keep the repo folders together so Vite can load the mobile artwork, fonts and font licences.

In the backend, configure `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `JWT_SECRET`, `BREVO_API_KEY` and the verified `BREVO_SENDER_EMAIL` in the local `.env`. Keep these values on the server. The development proxy expects port 5000.

In the first PowerShell window run the API.

```powershell
Set-Location 'D:\FYP Project\backend'
npm run dev
```

In the second window run the Admin website.

```powershell
Set-Location 'D:\FYP Project\Admin'
npm run dev
```

Open the address Vite prints, usually `http://127.0.0.1:5173`. The [Vite proxy](vite.config.js) forwards `/api/admin` to the local API. A local API connected to production Supabase and Brevo uses real accounts and sends real email.

## 3. Set the password and sign in

1. Choose **First visit or forgot your password?** and enter the approved address.
2. Choose **Send code**. Check the inbox and spam folder. The same message appears for every valid address to keep membership private. If delivery fails, check the backend configuration and Brevo transactional email logs.
3. Enter the newest six-digit code within 15 minutes. Each new request replaces the previous code. Five failed code submissions invalidate that code. Requests are limited to three per address per 15 minutes on each API instance.
4. Choose and confirm a password of at least 12 characters and at most 72 UTF-8 bytes. Then sign in. The same flow recovers a forgotten password.
5. **Dashboard** opens by default. With an empty word database an administrator can select **Import app catalogue** once. This copies 57 picture words and 20 colours, preserving their game IDs. A preview banner identifies bundled data until the import finishes. Later visits read the database.
6. Use **Sign out** before leaving a shared computer. If sign-out fails, reconnect and retry until the portal confirms it.

## 4. Manage words

The dashboard counts total entries, active publications, inactive publications and drafts. An entry under revision can have both a published version and a draft. Charts group active publications by category and difficulty. The latest six word events are visible to administrators.

1. Open **Word management**. Search in English, Urdu or Roman Urdu, for example `apple`, `سیب` or `seb`. Filter by category, difficulty and status. The list displays the latest draft when present. The detail panel lets you compare it with the published version.
2. Choose **Add word** or **Edit word**. Enter both words and clues, Roman Urdu spellings, category, difficulty and minimum age. For colours, select the colour swatch. Use the optional lists for synonyms, pronunciation variants and phonemes.
3. Use **Save draft** to save work before adding recordings. An approved reference recording in both languages is required for every new publication, including edits to the original bundled words. The original catalogue has no attached pronunciation recordings. Never upload recordings of children.
4. Attach MP3 or WAV files, each 0.1–10 seconds and up to 4 MB. The browser converts them into mono 16 kHz WAV files. The server checks the PCM format. Listen to both clips to check the actual language and pronunciation.
5. Choose **Validate**, review the saved draft and confirm **Publish**. Publication updates the admin word database. Mobile games and speech scoring still use bundled data until the planned content sync phase.
6. **Deactivate** keeps the published snapshot and its history. To reactivate, edit the entry, save a draft, validate and publish it. **Discard draft** keeps the last publication. A discarded entry that was never published remains in the audit log only.
7. **History** displays revisions for the selected word. **Activity logs** lists all word changes and has a separate account access tab. A conflicting edit requires refreshing and reviewing the latest revision.

### Bulk import

Download the CSV template in **Bulk import**. Use UTF-8 CSV or a JSON array with the same keys. Supply 1–100 entries in a file up to 512 KB. Import creates new drafts. It never replaces existing entries. Correct flagged rows in the source file and reselect it. The server checks for duplicates within the file and against active words and pending drafts.

| Fields | Input |
| --- | --- |
| `category` | `naming_objects`, `naming_food`, `naming_animals`, `colours` or `sounds` |
| `level`, `minAge` | 1–3 and 3–7 respectively |
| `swatch` | Hex colour such as `#224466` for colours |
| `en`, `ur`, `roman`, `enClue`, `urClue` | Required language fields |
| `enSynonyms`, `urSynonyms`, `enVariants`, `urVariants`, `enPhonemes`, `urPhonemes` | Optional lists. Separate values with a vertical bar or use JSON arrays. |
| `enAudio`, `urAudio` | Exact filenames selected alongside the import file. Blank fields leave recordings pending. |

Choose **Review rows** and **Save valid drafts**. Each row commits separately. Keep the dialog open during import. If the connection drops, check saved entries before retrying. Recording decoding takes place when saving each row.

## Permissions and sessions

| Capability | Administrator | Reviewer |
| --- | --- | --- |
| View charts, drafts, words and attached references | Yes | Yes |
| Import, edit, publish or deactivate words | Yes | No |
| View word revisions and the latest 20 access events | Yes | No |
| View family records | No | No |

The [word API](../backend/src/routes/adminWordRoutes.js) uses the [access policy](../backend/src/services/adminAccess.js). The database function rechecks the active admin session, checks the revision and records the change in one transaction. Both language mappings are stored in each word snapshot. Immutable audio clips are stored separately in a private table and shared between revisions. This design is for short pronunciation clips in the FYP catalogue.

One session per account lasts 30 minutes from sign-in. Only a digest of the random session token is stored in the database. The browser uses an HTTP-only, SameSite Strict cookie. A fresh login replaces the previous session. A password, email, role or active status change invalidates sessions and pending codes. Changing the address requires a new password. Visible tabs recheck access once a minute and on return. An interrupted connection can prevent sign-out from reaching the server.

The database owner can suspend access with the following query after replacing the address.

```sql
update public.admin_accounts set active = false
where email = lower(trim('your-email@example.com'))
returning email, role, active;
```

## Hosting and verification

Serve the web app over HTTPS and forward `/api/admin/*` on the same origin to Express. Preserve the path, cookies and request origin. Route API requests before the SPA fallback. Set `NODE_ENV=production` on the server for Secure cookies. Set `ADMIN_ORIGIN` to the exact public web origin without a trailing slash if the proxy changes the host or scheme. Keep the local value unset for the default Vite proxy. Configure `TRUST_PROXY` for the actual proxy chain. The IP and email limits are in memory per API process. The five-attempt code limit is enforced across processes in PostgreSQL.

The owner confirmed local sign-in. Phase 2 still needs browser and live database verification, including import, reviewer restrictions, duplicate words, conflicting edits, audio playback, Urdu layout and interrupted requests. Game content, mobile distribution and model management are later phases.
