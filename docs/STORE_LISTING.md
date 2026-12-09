# Chrome Web Store: exactly what to fill in

Upload `release/fillie-extension.zip` (`npm run package`). Images are in `release/store/`
(`npm run store:assets` rebuilds them). Fields below are in the order the dashboard shows them.

## Store listing tab

| Field | Value |
|---|---|
| Title / Summary | read from the package (already set) |
| **Description** | paste the block below |
| **Category** | Productivity (Workflow & Planning if it asks for a sub-category) |
| **Language** | English |
| **Store icon** | `src/assets/icon-128.png` |
| **Global promo video** | leave empty |
| **Screenshots** | the five `release/store/1-…5-*.jpg` files, in that order |
| **Small promo tile** | `release/store/small-tile-440x280.jpg` |
| **Marquee promo tile** | `release/store/marquee-1400x560.jpg` (optional but recommended) |
| **Official URL** | leave empty ("No registered URLs found"; it needs Search Console ownership, not required) |
| **Homepage URL** | `https://www.fillie.app` |
| **Support URL** | `https://www.fillie.app/contact` |
| **Mature content** | off |

### Description (paste)

```
Fillie fills job applications and other online forms from your profile, so you stop typing the same details again and again. You always read the answers and press submit yourself. Fillie never submits anything for you.

WHAT IT DOES
• One click (or Alt+Shift+F) fills the whole form: name, contact details, education, experience, projects, links and more.
• AI answers for open questions such as "Why do you want to work here?". Add your own free AI key (for example Google Gemini or Groq) and Fillie writes the answer from your profile. Without a key it still fills everything your profile covers.
• Heart an answer to save that exact question and answer with the application, then read them in Interview prep before the call.
• Every application is recorded for you, with status, pay, AI notes and a rating you can change.
• Interview reminders: a notification before each interview.
• Resumes: keep several and Fillie suggests the right one for each role.
• Sign in to keep your profile, answers and applications safe in the cloud and on every computer.

PRIVACY
• Fillie runs only when you press its button or shortcut.
• Your profile and your AI key stay on your device. Your AI key is never sent to Fillie's servers.
• Fillie never ticks consent boxes or submits a form on your behalf.

PRICING
3 free fillings every week. After that, a single one-time payment (₹449 or $5) unlocks unlimited use. No subscription. Payment is taken securely on fillie.app.

Made for students and job seekers who apply to a lot of places.
```

## Privacy tab

| Field | Value |
|---|---|
| **Single purpose** | `Fill online application forms from the user's saved profile and resume, and keep a record of the applications the user submits.` |
| **storage** | `Keeps the user's profile, resumes, settings and cached results on their device.` |
| **activeTab** | `Reads and fills the form on the page when the user presses the Fillie button or Alt+Shift+F.` |
| **alarms** | `Wakes the extension every 15 minutes to check for upcoming interviews, and to finish saving a cloud backup.` |
| **notifications** | `Shows the interview reminders the user asked for.` |
| **Host permission justification** | `Job and application forms can be on any website, so Fillie must be able to read and fill the form on the page the user chooses. It acts only when the user runs it. It also contacts the AI provider the user selected (Groq, Google Gemini, OpenRouter, Together, Cerebras) and Fillie's own account service (supabase.co) for sign-in, backup and applications.` |
| **Are you using remote code?** | No |
| **Data usage: collected** | Personally identifiable information, Authentication information, Website content |
| **Certifications (all three)** | tick: not sold to third parties · not used for unrelated purposes · not used for creditworthiness or lending |
| **Privacy policy URL** | `https://www.fillie.app/privacy` |

## Access tab → Test instructions

```
No account is needed to review. 1) Install and click the Fillie icon, then "Set up my profile" and type a name and email (or use "Import resume"). 2) Open any page with a form, for example https://www.fillie.app or any job application page, press Alt+Shift+F or the Fillie button: the form fills and the panel on the page lists what was filled. Fillie never submits the form. 3) Click the heart beside an answer to save it for Interview prep, then open the Fillie page > Database. Sign-in (Google, GitHub, Apple or email) and payment are optional and not needed to test; you get 3 free fillings per week.
```

## Distribution tab

Visibility **Public** (or Unlisted for a soft launch), all regions, free of charge. State that payment is optional and taken on fillie.app.

## Why "Submit for review" may be greyed out

The dashboard enables it only when every red field is done: description, category, language, icon, at least one screenshot, small promo tile, privacy answers, the permission justifications, the privacy-policy URL and the data-usage certifications. The "Why can't I submit?" link lists what is missing.
