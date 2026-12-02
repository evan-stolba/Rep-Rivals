# Turning on Rep Rivals online features (Supabase)

Accounts, friends and workout backup need a free Supabase database. About 10 minutes, one time.

## 1. Create the project
1. Go to **supabase.com** → **Start your project** → sign in (signing in with GitHub is easiest).
2. **New project**:
   - Name: `rep-rivals`
   - Database password: click **Generate**, then save it somewhere safe (a password manager). You won't need it in the app.
   - Region: the one closest to you
   - Plan: **Free**
3. Wait a minute or two while it sets up.

## 2. Create the tables
1. Left menu → **SQL Editor** → **New query**.
2. Open `supabase/schema.sql` from the Rep Rivals folder, copy everything, paste it in.
3. Click **Run**. It should say "Success. No rows returned".

## 3. Let people sign up without an email confirmation
Rep Rivals uses email + password and doesn't send any emails (Supabase's built-in email only reaches your own team, and a custom email service isn't set up yet).
1. Left menu → **Authentication** → **Sign In / Providers** → **Email**.
2. Turn **off** "Confirm email". Leave the Email provider itself **on**.
3. **Save**.

(Later, to allow "forgot password" emails, connect an email service such as Brevo under Authentication → SMTP.)

## 4. Tell Supabase where the app lives
**Authentication** → **URL Configuration** → **Site URL**: your GitHub Pages link, e.g. `https://yourname.github.io/rep-rivals/`. Save.

## 5. Connect the app
**Project Settings** → **API** (or **Data API / API Keys**). Copy:
- **Project URL** (looks like `https://abcdxyz.supabase.co`)
- **anon / public** key (a long string starting with `eyJ` or `sb_publishable_`)

Send those two to Claude, or paste them into `config.js`.

⚠️ **Never share the `service_role` / secret key.** That one can bypass all security rules. The anon/public key is designed to be public.

## Good to know
- **Forgotten passwords:** until an email service is connected, a forgotten password can't be reset by email. You can reset someone's password from Supabase → Authentication → Users if needed.
- **Free plan pauses** a project after about a week with nobody using it. Unpause it from the Supabase dashboard; nothing is lost.
