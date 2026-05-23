export const metadata = {
  title: 'Privacy Policy | Local Groups Directory',
};

export default function PrivacyPage() {
  return (
    <main className="legal-page">
      <section className="panel legal-card">
        <a className="ghost-btn" href="/">← Back</a>
        <h1>Privacy Policy</h1>
        <p className="subtle">Last updated: 23 May 2026</p>
        <h2>1. Information collected</h2>
        <p>The portal uses your mobile number for OTP login, ownership of submissions, moderation, and abuse prevention. Submitted group details, reports, and location requests are stored in the database.</p>
        <h2>2. Invite links</h2>
        <p>Approved group links become visible to logged-in users who match the selected filters. Do not submit private links without permission.</p>
        <h2>3. Analytics</h2>
        <p>When join tracking is enabled, the system may store click events, user agent and a hashed IP address for abuse detection and popularity sorting.</p>
        <h2>4. Admin access</h2>
        <p>Portal admins can review submissions, reports and location requests to keep the directory accurate and safe.</p>
        <h2>5. Data deletion</h2>
        <p>Contact the portal owner to remove submissions or request deletion of account-related data.</p>
      </section>
    </main>
  );
}
