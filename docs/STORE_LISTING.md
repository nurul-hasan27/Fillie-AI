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
| **Screenshots** | delete any old ones, then upload in this order: `1-popup.jpg`, `2-fill.jpg`, `3-heart.jpg`, `4-database.jpg`, `5-prep.jpg` (all in `release/store/`) |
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
• One click (or Alt+Shift+F) fills the form: name, contact details, education, experience, projects, links and more.
• AI answers for open questions such as "Why do you want to work here?". Add your own free AI key (for example Google Gemini or Groq) and Fillie writes the answer from your profile. Without a key it still fills what your profile covers.
• Heart an answer to save that exact question and answer with the application, then read them in Interview prep before the call.
• Applications you fill are recorded for you, with status, pay, AI notes and a rating you can change.
• Interview reminders: a notification before each interview.
• Resumes: keep several and Fillie suggests the right one for each role.
• Sign in to keep your profile, answers and applications safe in the cloud and on every computer.

PRIVACY
• Fillie runs only when you press its button or shortcut.
• Without signing in, your profile and resumes stay in your browser. If you sign in, your profile, resumes, answers, settings and applications are saved to your Fillie account so you can get them back.
• To count the free fillings, Fillie sends a scrambled device signature and counts of filled answers, never the answers themselves.
• For AI answers, the question and the profile facts needed for it go to the AI service you chose. Your AI key stays on your device and is never sent to Fillie's servers.
• Fillie never ticks consent boxes or submits a form on your behalf.

PRICING
3 free fillings every week. After that, a single one-time payment (₹449 or $5) unlocks unlimited use. No subscription. Payment is taken securely through Razorpay on fillie.app.

Made for students and job seekers who apply to a lot of places.
```

## Privacy tab

| Field | Value |
|---|---|
| **Single purpose** | `Fill online application forms from the user's saved profile and resume, and keep a record of the applications the user submits.` |
| **storage** | `Keeps the user's profile, resumes, settings and cached results on their device.` |
| **activeTab** | `Reads and fills the form on the page when the user presses the Fillie button or Alt+Shift+F.` |
| **alarms** | `Checks every 15 minutes for upcoming interviews so reminders arrive on time, and finishes saving the user's cloud backup after a change.` |
| **notifications** | `Shows the interview reminders the user asked for.` |
| **Host permission justification** | `Job and application forms can be on any website, so Fillie must be able to read and fill the form on the page the user chooses. It acts only when the user runs it. It also contacts the AI provider the user selected (Groq, Google Gemini, OpenRouter, Together, Cerebras) and Fillie's own account service (supabase.co) for sign-in, backup and applications.` |
| **Are you using remote code?** | No |
| **Data usage: collected** | tick exactly: **Personally identifiable information**, **Authentication information**, **Web history** (page addresses of applications), **Website content** (questions and job text). Leave the others unticked. |
| **Certifications (all three)** | tick: not sold to third parties · not used for unrelated purposes · not used for creditworthiness or lending |
| **Privacy policy URL** | `https://www.fillie.app/privacy` |

## Access tab → Test instructions

Leave **Username** and **Password** empty. Paste into the instructions box (the limit is 500 characters; this is under it):

```
No account or payment is needed.
1) Click the Fillie icon > "Set up my profile". Type a name, email and phone.
2) Open https://httpbin.org/forms/post
3) Press Alt+Shift+F, or click the icon > "Fill this page". The name, phone and email are filled and a panel lists the answers. Fillie never submits the form.
4) Click the heart on an answer to save it. Open the Fillie page > Database to see the record and Interview prep.
Sign-in is optional. 3 fills a week are free.
```

## Account / Settings page (once)

- **Contact email**: use `fillie.company@gmail.com` (the one on fillie.app/contact) and click the verification link Google sends.
- **Trader / non-trader**: Google asks this for EU users. Because Fillie takes payments, "trader" is the likely answer, and a trader's contact details are shown on the listing. This is a legal declaration, so decide it yourself.

## Add to the website privacy page before submitting

Google requires the privacy policy to say this (add it to https://www.fillie.app/privacy, in the `fillie-website` repo):

```
Chrome extension: Fillie reads the form on a page only when you run it. It stores, with each application, the page address, company, role, job description, the answers it filled and the resume text used. Passwords, payment, identity-number and demographic fields are not stored. The use of information received by Fillie complies with the Chrome Web Store User Data Policy, including the Limited Use requirements. We do not sell this data, use it for advertising, or use it to judge creditworthiness.
```

## Distribution tab

Visibility **Public** (or Unlisted for a soft launch), all regions, free of charge. If you see a **Contains in-app purchases** box, tick it. Payment is optional and taken on fillie.app.

## Why "Submit for review" may be greyed out

The dashboard enables it only when every red field is done: description, category, language, icon, at least one screenshot, small promo tile, privacy answers, the permission justifications, the privacy-policy URL and the data-usage certifications. The "Why can't I submit?" link lists what is missing.
