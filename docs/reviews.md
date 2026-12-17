# Genuine reviews and feedback

The public /reviews page is available after deploying v3.4. Visitors can give a 1–5 star rating and written feedback without an account. The page prepares an email draft locally. Nothing is sent automatically; the visitor must open their email client and send the message, or copy it into an email. The sender's email is then visible to the operator. This uses the existing SUPPORT_EMAIL Worker setting, not a new database or email-sending API. Confirm that the support mailbox works and is monitored.

## Publishing a real review

1. Ask people who have actually tried ExpenseHub for honest feedback, including problems. Do not fabricate endorsements, import AI persona responses as real user reviews, or selectively request only positive ratings.
2. Check the original message and permission to publish. Publication is off by default; a private rating or feedback email must stay private. Ask the author if their permission or identity is unclear.
3. Only add an approved review to `shared/reviews.json`. This list starts as `[]`. Each entry must have a consented display name (or Anonymous), an integer rating from 1 to 5, the author's actual feedback text, date in YYYY-MM-DD format, and `consent: true`. The corresponding field names are `name`, `rating`, `text`, `date` and `consent`. Do not change the meaning of the review.
4. Remove contact details, financial records, and other sensitive information from anything published. Obtain the author's approval before publishing edited text. This file is part of the public repository and the published website; never put private submissions or proof of consent in it.
5. Run `npm test` and `npm run check:bundle`, commit the approved list and run `npm run deploy`. Handle withdrawal requests promptly, including the fact that repository history and external copies may retain previously published information.

There is no fabricated rating count or AggregateRating markup. The review page is noindex and excluded from the 10-page public sitemap. Review content is escaped and structurally validated at build time. The review page performs no automatic feedback submission and adds no third-party analytics or financial-data access. Verify actual email delivery and moderation before inviting users to submit reviews.
